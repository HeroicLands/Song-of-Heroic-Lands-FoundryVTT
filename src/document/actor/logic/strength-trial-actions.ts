/*
 * This file is part of the Song of Heroic Lands (SoHL) system for Foundry VTT.
 * Copyright (c) 2024-2026 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 *
 * This work is licensed under the GNU General Public License v3.0 (GPLv3).
 * You may copy, modify, and distribute it under the terms of that license.
 *
 * For full terms, see the LICENSE.md file in the project root or visit:
 * https://www.gnu.org/licenses/gpl-3.0.html
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { dialog, fvttCurrentUser, fvttRandomId, fvttResolveUuid } from "@src/core/FoundryHelpers";
import type { SohlActor } from "@src/document/actor/foundry/SohlActor";
import type { BeingLogic } from "@src/document/actor/logic/BeingLogic";
import type { CombatResult } from "@src/entity/result/CombatResult";
import type { SohlActionContext } from "@src/entity/action/SohlActionContext";
import type { SohlSpeaker } from "@src/core/logic/SohlSpeaker";
import { SimpleRoll } from "@src/entity/roll/SimpleRoll";
import { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import { bodyPartSide } from "@src/entity/body/laterality";
import {
    answerStrengthTrial,
    isGrabOrHoldTechnique,
    isGrabOrHoldMode,
    prepareStrengthTrial,
    strengthTrialTechnique,
    type StrengthTrialChoice,
    type PendingStrengthTrial,
    type SettledStrengthTrial,
} from "@src/entity/strikemode/strengthTrialOffer";
import { toFilePath } from "@src/utils/helpers";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { postActionCard } from "@src/document/chat/action-card";

/** Canonical target-owned offer; button scopes carry only its id and actor UUID. */
export interface StrengthTrialOffer {
    /** Fresh request id, shared by the two owner-controlled records. */
    id: string;
    /** Actor and controller who initiated the successful melee attack. */
    initiatorUuid: string;
    initiatorUserId: string;
    /** Actor and controller who answered the melee attack. */
    targetUuid: string;
    targetUserId: string;
    /** Actual initiating mode, resolved afresh before rolling. */
    mode: StrikeModeBase.PointerData;
    /** Actual struck part, resolved before any trial choices. */
    targetPartCode: string;
    /** Earned Impact TAs available for the owner to spend. */
    availableTA: number;
    /** Offer stays live until the target answers or dismisses it. */
    status: "offered" | "settled";
    /** Once settled, the immutable target-owned trial outcome. */
    settled?: SettledStrengthTrial;
}

/** Only lookup keys cross the card boundary; all other fields are read from flags. */
export interface StrengthTrialScope {
    offerId: string;
    targetUuid: string;
}

/** Lookup keys for an offer awaiting the affected actor's owner. */
export interface StrengthTrialActivationScope extends StrengthTrialScope {
    initiatorUuid: string;
}

/** Source-owned exchange snapshot, before the target accepts their offer. */
type StrengthTrialActivation = Omit<StrengthTrialOffer, "status" | "settled">;

/** Foundry's extensible flags port; upstream typings only enumerate core flags. */
interface FlagPort {
    getFlag(scope: string, key: string): unknown;
    setFlag(scope: string, key: string, value: unknown): Promise<unknown>;
}

/**
 * Typed boundary for participant-owned flags.
 * @param actor - Actor carrying extensible system flags.
 * @returns The document flag port.
 */
function flags(actor: SohlActor): FlagPort {
    return actor as unknown as FlagPort;
}

const active = new Set<string>();

/**
 * Revalidate owner and bound controller before any dialog, roll or write.
 * @param actor - Live participant actor.
 * @param userId - Controller bound to this request.
 * @returns Whether this client may act for that participant.
 */
function authorized(actor: SohlActor, userId: string): boolean {
    return actor.isOwner && fvttCurrentUser().id === userId;
}

/**
 * Resolve the live actor addressed by a persisted record.
 * @param uuid - Canonical actor identity.
 * @returns A live Being actor, if present.
 */
function actorAt(uuid: string): SohlActor | undefined {
    const actor = fvttResolveUuid(uuid) as SohlActor | undefined;
    return actor?.documentName === "Actor" && actor.type === "being" ? actor : undefined;
}

/**
 * Read the target-owned canonical offer.
 * @param target - Actor owning the request.
 * @param id - Request identifier.
 * @returns A matching offer, if present.
 */
function readOffer(target: SohlActor, id: string): StrengthTrialOffer | undefined {
    const offer = flags(target).getFlag("sohl", `strengthTrialOffers.${id}`) as
        StrengthTrialOffer | undefined;
    return offer?.id === id && offer.targetUuid === target.uuid ? offer : undefined;
}

/**
 * The Impact Tactical Advantages a side earned in an exchange: the margin's,
 * plus the Impact advantages of its combat maneuver. A side that did not win
 * earns none.
 * @param result - The resolved exchange.
 * @param side - The side spending them.
 * @returns How many Impact Tactical Advantages the side may spend.
 */
export function impactTacticalAdvantages(
    result: CombatResult,
    side: "attacker" | "defender",
): number {
    const ta = result.tacticalAdvantages;
    if (ta.side !== side) return 0;
    return ta.count + (ta.maneuver?.impact ?? 0);
}

/**
 * Offer a Strength Trial after a successful Grab or Hold attack or winning counterstrike.
 * The affected owner creates the canonical offer; a winning counterstriker can
 * record an activation on their own actor and invite the affected owner first.
 * This creates no injury and rolls no trial dice.
 * @param result - Evaluated exchange with live mode/participant pointers.
 * @param speaker - Current client's posting speaker.
 */
export async function offerStrengthTrial(
    result: CombatResult,
    speaker: SohlSpeaker,
): Promise<void> {
    const counterstrike = result.targetWins && result.defenderLandsBlow;
    const attack =
        counterstrike ? (result.defendResult as typeof result.attackResult) : result.attackResult;
    if ((!counterstrike && !result.attackerLandsBlow) || !isGrabOrHoldMode(attack.mode)) return;
    const initiator = attack.token?.actor;
    const target = (counterstrike ? result.attackResult : result.defendResult).token?.actor;
    const mode = attack.mode;
    if (!initiator?.uuid || !target?.uuid || !mode) return;
    const body = (target.logic as BeingLogic).body?.structure;
    if (!body) return;
    const aimedCode = attack.aimBodyPartCode;
    const aimedPart =
        aimedCode ? body.parts.find((part) => part.shortcode === aimedCode) : undefined;
    const redirected = !counterstrike && result.limbBlockStrikesLimb;
    if (!redirected && aimedCode && !aimedPart) return;
    const hit =
        redirected ? undefined : (
            body.aimZone({
                targetZoneNumber: aimedPart?.zone.zoneNumbers[0] ?? 1,
                zoneDie: aimedPart ? Math.max(1, attack.spread) : body.maxZoneNumber,
            })
        );
    const struckPart =
        redirected ?
            body.getLocationByCode(result.blockingLimbLocationCode)?.bodyPart
        :   hit && !hit.isMiss && hit.location?.bodyPart;
    if (!struckPart) return;
    const targetUserId = counterstrike ? result.attackResult.speaker?.userId : fvttCurrentUser().id;
    if (!targetUserId) return;
    const activation: StrengthTrialActivation = {
        id: fvttRandomId(),
        initiatorUuid: initiator.uuid,
        initiatorUserId: attack.speaker.userId ?? fvttCurrentUser().id,
        targetUuid: target.uuid,
        targetUserId,
        mode: mode.pointerData,
        targetPartCode: struckPart.shortcode,
        availableTA: impactTacticalAdvantages(result, counterstrike ? "defender" : "attacker"),
    };
    if (!authorized(target, targetUserId)) {
        if (!authorized(initiator, activation.initiatorUserId)) return;
        await flags(initiator).setFlag(
            "sohl",
            `strengthTrialActivations.${activation.id}`,
            activation,
        );
        await postActionCard(speaker, {
            template: toFilePath("systems/sohl/templates/chat/strength-trial-offer.hbs"),
            data: { initiator: initiator.name, target: target.name },
            buttons: [
                {
                    action: "activateStrengthTrial",
                    handlerUuid: target.uuid,
                    scope: {
                        offerId: activation.id,
                        initiatorUuid: initiator.uuid,
                        targetUuid: target.uuid,
                    },
                    label: sohl.i18n.localize("SOHL.StrengthTrial.answer"),
                    skipDialog: false,
                },
            ],
        });
        return;
    }
    await createStrengthTrialOffer(target, activation, speaker);
}

/**
 * The affected owner accepts an exchange recorded on its initiating owner's actor.
 * Only lookup keys cross the card boundary; the canonical snapshot stays source-owned.
 * @param logic - Affected actor's owner-controlled logic.
 * @param context - Source activation and affected actor lookup keys.
 */
export async function activateStrengthTrial(
    logic: BeingLogic,
    context: SohlActionContext<Partial<StrengthTrialActivationScope>>,
): Promise<void> {
    const { offerId, initiatorUuid, targetUuid } = context.scope;
    const target = logic.actor;
    const source = initiatorUuid && actorAt(initiatorUuid);
    if (!target?.isOwner || !offerId || !source || target.uuid !== targetUuid) return;
    const activation = flags(source).getFlag("sohl", `strengthTrialActivations.${offerId}`) as
        StrengthTrialActivation | undefined;
    if (
        !activation ||
        activation.id !== offerId ||
        activation.initiatorUuid !== source.uuid ||
        activation.targetUuid !== target.uuid
    )
        return;
    const mode = StrikeModeBase.fromPointerData(activation.mode);
    if (
        !isGrabOrHoldMode(mode) ||
        mode?.parent.actor?.uuid !== source.uuid ||
        !logic.body?.structure.parts.some((part) => part.shortcode === activation.targetPartCode)
    )
        return;
    await createStrengthTrialOffer(target, activation, logic.speaker);
}

/**
 * Persist an offer once on its affected owner's actor, then offer the initiator's choices.
 * @param target - Owner-controlled affected actor.
 * @param activation - Canonical exchange snapshot.
 * @param speaker - Client's posting speaker.
 */
async function createStrengthTrialOffer(
    target: SohlActor,
    activation: StrengthTrialActivation,
    speaker: SohlSpeaker,
): Promise<void> {
    if (!authorized(target, activation.targetUserId)) return;
    const initiator = actorAt(activation.initiatorUuid);
    if (!initiator) return;
    const existing = readOffer(target, activation.id);
    const offer: StrengthTrialOffer = existing ?? {
        ...activation,
        status: "offered",
    };
    if (offer.initiatorUuid !== initiator.uuid || offer.status !== "offered") return;
    if (existing && !authorized(target, existing.targetUserId)) return;
    if (!existing) await flags(target).setFlag("sohl", `strengthTrialOffers.${offer.id}`, offer);
    await postActionCard(speaker, {
        template: toFilePath("systems/sohl/templates/chat/strength-trial-offer.hbs"),
        data: { initiator: initiator.name, target: target.name },
        buttons: [
            {
                action: "beginStrengthTrial",
                handlerUuid: initiator.uuid,
                scope: { offerId: offer.id, targetUuid: target.uuid },
                label: sohl.i18n.localize("SOHL.StrengthTrial.choose"),
                skipDialog: false,
            },
        ],
    });
}

/**
 * Choose participating hands and TA spend, then roll only the initiator.
 * Persist the committed die before inviting the target, so retries cannot reroll.
 * @param logic - Initiator's owner-controlled Being Logic.
 * @param context - Card lookup keys; other button data is ignored.
 * @returns The committed initiator trial, or undefined when declined or stale.
 */
export async function beginStrengthTrial(
    logic: BeingLogic,
    context: SohlActionContext<Partial<StrengthTrialScope>>,
): Promise<PendingStrengthTrial | undefined> {
    const { offerId, targetUuid } = context.scope;
    if (!offerId || !targetUuid) return undefined;
    const target = actorAt(targetUuid);
    const actor = logic.actor;
    const offer = target && readOffer(target, offerId);
    if (
        !actor?.uuid ||
        !target ||
        !offer ||
        offer.status !== "offered" ||
        offer.initiatorUuid !== actor.uuid ||
        !authorized(actor, offer.initiatorUserId)
    )
        return undefined;
    const key = `${actor.uuid}:${offerId}`;
    if (active.has(key)) return undefined;
    active.add(key);
    try {
        let pending = flags(actor).getFlag("sohl", `strengthTrials.${offerId}`) as
            PendingStrengthTrial | undefined;
        if (!pending) {
            const mode = StrikeModeBase.fromPointerData(offer.mode);
            const technique = strengthTrialTechnique(mode);
            if (
                !isGrabOrHoldMode(mode) ||
                !mode ||
                !technique ||
                mode.parent.actor?.uuid !== actor.uuid
            )
                return undefined;
            const roles =
                (mode.parent.data as { impairedByRoles?: string[] }).impairedByRoles ?? [];
            // A weapon that takes or holds is gripped by the hand that wields
            // it; a combat technique needs a free hand of its own.
            const weaponMode =
                !isGrabOrHoldTechnique(mode) && !!(mode.traits.take || mode.traits.hold);
            const freeParts = () =>
                logic.body?.structure.parts.filter(
                    (p) =>
                        !p.immobilized &&
                        (weaponMode ?
                            roles.length ?
                                p.roles.some((role) => roles.includes(role))
                            :   p.canHoldItem &&
                                (!p.heldItemId || p.heldItemId === mode.parent.item?.id)
                        :   p.canHoldItem &&
                            !p.heldItemId &&
                            p.roles.some((role) => roles.includes(role))),
                ) ?? [];
            const parts = freeParts();
            const targetParts = (target.logic as BeingLogic).body?.structure.parts ?? [];
            const response = await dialog({
                title: sohl.i18n.localize("SOHL.StrengthTrial.choose"),
                template: toFilePath("systems/sohl/templates/dialog/strength-trial-dialog.hbs"),
                data: {
                    parts: parts.map((p) => ({ code: p.shortcode, name: p.name })),
                    targetParts: targetParts
                        .filter(
                            (p) => !offer.targetPartCode || p.shortcode === offer.targetPartCode,
                        )
                        .map((p) => ({ code: p.shortcode, name: p.name })),
                    availableTA: offer.availableTA,
                },
            });
            if (!response) return undefined;
            const liveOffer = readOffer(target, offerId);
            if (
                !liveOffer ||
                liveOffer.status !== "offered" ||
                JSON.stringify(liveOffer) !== JSON.stringify(offer) ||
                !authorized(actor, offer.initiatorUserId)
            )
                return undefined;
            const data = response.data;
            const choice: StrengthTrialChoice = {
                partCodes: [data.firstHand, data.secondHand].filter(Boolean),
                impactTacticalAdvantages: Number(data.impactTA ?? 0),
            };
            const liveParts = freeParts();
            const modifiers = prepareStrengthTrial(mode, choice, {
                partCodes: liveParts.map((p) => p.shortcode),
                offSidePartCodes: liveParts
                    .filter((p) => logic.dominantSide && bodyPartSide(p) !== logic.dominantSide)
                    .map((p) => p.shortcode),
                impactTacticalAdvantages: offer.availableTA,
            });
            if (
                !targetParts.some((p) => p.shortcode === data.targetPart) ||
                (offer.targetPartCode && data.targetPart !== offer.targetPartCode)
            )
                return undefined;
            const strength = logic.getItemLogic("str", "attribute")?.score?.effective;
            if (strength == null) return undefined;
            pending = {
                id: offer.id,
                initiatorUuid: actor.uuid,
                targetUuid: offer.targetUuid,
                targetPartCode: data.targetPart,
                technique,
                choice,
                status: "awaiting-target",
                initiator: {
                    strength,
                    die: new SimpleRoll({ numDice: 1, dieFaces: 6 }, { parent: logic }).roll(),
                    modifiers,
                },
            };
            await flags(actor).setFlag("sohl", `strengthTrials.${offer.id}`, pending);
        }
        await postActionCard(logic.speaker, {
            template: toFilePath("systems/sohl/templates/chat/strength-trial-request.hbs"),
            data: { initiator: actor.name, target: target.name, trial: pending },
            buttons: [
                {
                    action: "answerStrengthTrial",
                    handlerUuid: offer.targetUuid,
                    scope: { offerId, targetUuid: target.uuid },
                    label: sohl.i18n.localize("SOHL.StrengthTrial.answer"),
                    skipDialog: false,
                },
            ],
        });
        return pending;
    } finally {
        active.delete(key);
    }
}

/**
 * The target confirms and rolls their own d6; ties and losses apply no effect.
 * Persist the terminal result before posting so a repeated click cannot reroll.
 * @param logic - Addressed target's owner-controlled Being Logic.
 * @param context - Lookup keys for the canonical participant records.
 * @returns The persisted outcome, or undefined when declined or stale.
 */
export async function respondStrengthTrial(
    logic: BeingLogic,
    context: SohlActionContext<Partial<StrengthTrialScope>>,
): Promise<SettledStrengthTrial | undefined> {
    const { offerId, targetUuid } = context.scope;
    const actor = logic.actor;
    if (!actor?.uuid || !offerId || actor.uuid !== targetUuid) return undefined;
    const offer = readOffer(actor, offerId);
    if (!offer || !authorized(actor, offer.targetUserId)) return undefined;
    if (offer.status === "settled") {
        if (offer.settled) await postStrengthTrialResult(logic, offer, offer.settled);
        return offer.settled;
    }
    const key = `${actor.uuid}:${offerId}`;
    if (active.has(key)) return undefined;
    active.add(key);
    try {
        const initiator = actorAt(offer.initiatorUuid);
        const pending =
            initiator &&
            (flags(initiator).getFlag("sohl", `strengthTrials.${offerId}`) as
                PendingStrengthTrial | undefined);
        if (
            !pending ||
            pending.id !== offerId ||
            pending.initiatorUuid !== initiator?.uuid ||
            pending.targetUuid !== actor.uuid
        )
            return undefined;
        const confirmed = await dialog({
            title: sohl.i18n.localize("SOHL.StrengthTrial.answer"),
            template: toFilePath("systems/sohl/templates/dialog/strength-trial-answer-dialog.hbs"),
            data: {
                initiator: initiator.name,
                act: pending.technique === "grab" ? "SOHL.Grab.name" : "SOHL.Hold.name",
            },
        });
        if (!confirmed) return undefined;
        const liveOffer = readOffer(actor, offerId);
        const livePending = flags(initiator).getFlag("sohl", `strengthTrials.${offerId}`);
        if (
            !authorized(actor, offer.targetUserId) ||
            liveOffer?.status !== "offered" ||
            JSON.stringify(livePending) !== JSON.stringify(pending)
        )
            return undefined;
        const strength = logic.getItemLogic("str", "attribute")?.score?.effective;
        if (strength == null) return undefined;
        const settled = answerStrengthTrial(pending, {
            targetUuid: actor.uuid,
            strength,
            die: new SimpleRoll({ numDice: 1, dieFaces: 6 }, { parent: logic }).roll(),
        });
        await flags(actor).setFlag("sohl", `strengthTrialOffers.${offerId}`, {
            ...offer,
            status: "settled",
            settled,
        });
        await postStrengthTrialResult(logic, offer, settled);
        return settled;
    } finally {
        active.delete(key);
    }
}

/**
 * Repost a persisted outcome without rolling or applying its effect.
 * @param logic - Target owner logic.
 * @param offer - Canonical participant request.
 * @param settled - Persisted trial outcome.
 */
async function postStrengthTrialResult(
    logic: BeingLogic,
    offer: StrengthTrialOffer,
    settled: SettledStrengthTrial,
): Promise<void> {
    const actor = logic.actor;
    if (!actor?.uuid) return;
    await postActionCard(logic.speaker, {
        template: toFilePath("systems/sohl/templates/chat/strength-trial-result.hbs"),
        data: {
            initiator: actorAt(offer.initiatorUuid)?.name,
            target: actor.name,
            trial: settled,
        },
        buttons:
            settled.outcome.initiatorWins ?
                [
                    {
                        action: settled.technique === "grab" ? "releaseGrab" : "applyHold",
                        handlerUuid: actor.uuid,
                        scope: { offerId: offer.id, targetUuid: actor.uuid },
                        label: sohl.i18n.localize(
                            settled.technique === "grab" ? "SOHL.Grab.release" : "SOHL.Hold.apply",
                        ),
                        skipDialog: false,
                    },
                ]
            :   undefined,
    });
}
