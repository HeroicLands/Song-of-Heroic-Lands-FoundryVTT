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
import type { SohlItem } from "@src/document/item/foundry/SohlItem";
import type { SohlActor } from "@src/document/actor/foundry/SohlActor";
import type { BeingLogic } from "@src/document/actor/logic/BeingLogic";
import type { SohlActionContext } from "@src/entity/action/SohlActionContext";
import type { StrengthTrialOffer, StrengthTrialScope } from "./strength-trial-actions";
import { planGrab } from "@src/entity/body/grab";
import { toFilePath } from "@src/utils/helpers";
// eslint-disable-next-line @typescript-eslint/no-restricted-imports
import { postActionCard } from "@src/document/chat/action-card";

/** Target-owned escrow of a won Grab; it survives an interrupted inventory handoff. */
export interface GrabEscrow {
    status: "prepared" | "released";
    sourceIds: string[];
    /** Original source documents, retained to refuse replacement or modified-item retries. */
    sourceItems: Record<string, PlainObject>;
    rootId: string;
    items: PlainObject[];
    carriedIds: string[];
}

/** A Strength Trial offer carrying the escrow of its won Grab. */
type GrabOffer = StrengthTrialOffer & { grab?: GrabEscrow };

/** Foundry's extensible flags port; upstream typings only enumerate core flags. */
interface FlagPort {
    getFlag(scope: string, key: string): unknown;
    setFlag(scope: string, key: string, value: unknown): Promise<unknown>;
}

/**
 * Typed boundary for participant-owned flags.
 * @param doc - Actor or item carrying extensible system flags.
 * @returns The document flag port.
 */
function flags(doc: SohlActor | SohlItem): FlagPort {
    return doc as unknown as FlagPort;
}

const active = new Set<string>();

/**
 * Revalidate owner and bound controller before any dialog or write.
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
function readOffer(target: SohlActor, id: string): GrabOffer | undefined {
    const offer = flags(target).getFlag("sohl", `strengthTrialOffers.${id}`) as
        GrabOffer | undefined;
    return offer?.id === id && offer.targetUuid === target.uuid ? offer : undefined;
}

/**
 * Confirm a won Grab on the losing owner's client and release every target grip.
 * Save the complete item subtree before removing it, then offer an owner-bound
 * acceptance to the taker. An interrupted release can resume without resnapshotting.
 * @param logic - The addressed target's Being Logic.
 * @param context - Canonical trial lookup keys.
 */
export async function releaseGrab(
    logic: BeingLogic,
    context: SohlActionContext<Partial<StrengthTrialScope>>,
): Promise<void> {
    const { offerId, targetUuid } = context.scope;
    const actor = logic.actor;
    if (!actor?.uuid || !offerId || actor.uuid !== targetUuid) return;
    let offer = readOffer(actor, offerId);
    if (
        !offer?.settled?.outcome.initiatorWins ||
        offer.settled.technique !== "grab" ||
        !authorized(actor, offer.targetUserId)
    )
        return;
    const key = `${actor.uuid}:${offerId}:grab`;
    if (active.has(key)) return;
    active.add(key);
    try {
        if (!offer.grab) {
            const parts = logic.body?.structure.parts ?? [];
            const plan = planGrab(offer.settled.targetPartCode, parts, []);
            const root = plan && actor.items.get(plan.itemId);
            if (!plan || !root) return;
            const confirmed = await dialog({
                title: sohl.i18n.localize("SOHL.Grab.release"),
                template: toFilePath("systems/sohl/templates/dialog/grab-confirm.hbs"),
                data: { itemName: root.name },
            });
            if (!confirmed) return;
            if (
                !authorized(actor, offer.targetUserId) ||
                JSON.stringify(readOffer(actor, offerId)) !== JSON.stringify(offer)
            )
                return;
            // The owner can rearrange gear while the confirmation is open.
            const current = planGrab(offer.settled.targetPartCode, logic.body.structure.parts, []);
            if (current?.itemId !== root.id) return;
            const sourceIds = new Set([root.id]);
            let changed = true;
            while (changed) {
                changed = false;
                for (const item of actor.items) {
                    const parent = (item.system as { containerId?: string }).containerId;
                    if (parent && sourceIds.has(parent) && !sourceIds.has(item.id)) {
                        sourceIds.add(item.id);
                        changed = true;
                    }
                }
            }
            const idMap = new Map([...sourceIds].map((id) => [id, fvttRandomId()]));
            const carriedIds: string[] = [];
            const sourceItems: Record<string, PlainObject> = {};
            const items = [...sourceIds].map((id) => {
                const data = actor.items.get(id)!.toObject() as unknown as PlainObject;
                sourceItems[id] = structuredClone(data);
                const system = data.system as PlainObject;
                const parent = system.containerId as string | undefined;
                data._id = idMap.get(id);
                data.folder = null;
                delete data._stats;
                const itemFlags = (data.flags ?? {}) as PlainObject;
                data.flags = {
                    ...itemFlags,
                    sohl: {
                        ...((itemFlags.sohl ?? {}) as PlainObject),
                        grab: { offerId, sourceUuid: actor.uuid, sourceItemId: id },
                    },
                };
                system.containerId = parent && idMap.has(parent) ? idMap.get(parent) : null;
                if (system.isCarried) carriedIds.push(idMap.get(id)!);
                system.isCarried = false;
                return data;
            });
            offer = {
                ...offer,
                grab: {
                    status: "prepared",
                    sourceIds: [...sourceIds],
                    sourceItems,
                    rootId: idMap.get(root.id)!,
                    items,
                    carriedIds,
                },
            };
            await flags(actor).setFlag("sohl", `strengthTrialOffers.${offerId}`, offer);
        }
        const escrow = offer.grab!;
        if (escrow.status === "prepared") {
            // Validate the complete remaining subtree before clearing any grip or
            // deleting gear. A reused source id alone never proves an original.
            const remaining = escrow.sourceIds.filter((id) => actor.items.has(id));
            for (const id of remaining) {
                const snapshot = escrow.sourceItems?.[id];
                const current = actor.items.get(id)!.toObject();
                if (!snapshot || !sameSourceItem(snapshot, current))
                    throw new Error(
                        "Grab source item changed or was replaced after escrow preparation",
                    );
            }
            const parts = logic.body.structure.parts.filter(
                (part) => !!part.heldItemId && escrow.sourceIds.includes(part.heldItemId),
            );
            if (parts.length)
                await logic.data.update(
                    logic.body.structure.setPartFieldsUpdate(
                        parts.map((part) => ({ index: part.index, changes: { heldItemId: null } })),
                    ),
                );
            if (remaining.length) await actor.deleteEmbeddedDocuments("Item", remaining);
            offer = { ...offer, grab: { ...escrow, status: "released" } };
            await flags(actor).setFlag("sohl", `strengthTrialOffers.${offerId}`, offer);
        }
        await postActionCard(logic.speaker, {
            template: toFilePath("systems/sohl/templates/chat/grab-released.hbs"),
            data: { itemName: escrow.items.find((item) => item._id === escrow.rootId)?.name },
            buttons: [
                {
                    action: "acceptGrab",
                    handlerUuid: offer.initiatorUuid,
                    scope: { offerId, targetUuid: actor.uuid },
                    label: sohl.i18n.localize("SOHL.Grab.accept"),
                    skipDialog: false,
                },
            ],
        });
    } finally {
        active.delete(key);
    }
}

/**
 * Compare persisted source snapshots independently of object-key ordering.
 * @param original - Owner-approved original item source.
 * @param current - Live source at the same id.
 * @returns Whether all persisted values still match.
 */
function sameSourceItem(original: unknown, current: unknown): boolean {
    if (original === current) return true;
    if (!original || !current || typeof original !== "object" || typeof current !== "object")
        return false;
    if (Array.isArray(original) || Array.isArray(current))
        return (
            Array.isArray(original) &&
            Array.isArray(current) &&
            original.length === current.length &&
            original.every((entry, index) => sameSourceItem(entry, current[index]))
        );
    const left = original as Record<string, unknown>;
    const right = current as Record<string, unknown>;
    const keys = Object.keys(left);
    return (
        keys.length === Object.keys(right).length &&
        keys.every((key) => Object.hasOwn(right, key) && sameSourceItem(left[key], right[key]))
    );
}

/**
 * Accept an escrowed Grab on the taker's own client. Fixed destination ids make
 * resumed creation idempotent; the complete subtree moves together. A full-handed
 * taker receives it uncarried, the system's representation of an item on the ground.
 * @param logic - The taker's Being Logic.
 * @param context - Target-owned escrow lookup keys.
 */
export async function acceptGrab(
    logic: BeingLogic,
    context: SohlActionContext<Partial<StrengthTrialScope>>,
): Promise<void> {
    const { offerId, targetUuid } = context.scope;
    const actor = logic.actor;
    const target = targetUuid && actorAt(targetUuid);
    const offer = target && offerId && readOffer(target, offerId);
    if (
        !actor?.uuid ||
        !target ||
        !offer ||
        offer.initiatorUuid !== actor.uuid ||
        !authorized(actor, offer.initiatorUserId) ||
        offer.grab?.status !== "released" ||
        offer.grab.sourceIds.some((id) => target.items.has(id))
    )
        return;
    const key = `${actor.uuid}:${offerId}:accept`;
    if (active.has(key)) return;
    active.add(key);
    try {
        const completed = flags(actor).getFlag("sohl", `grabAccepted.${offerId}`);
        if (completed) return;
        const escrow = offer.grab;
        const confirmed = await dialog({
            title: sohl.i18n.localize("SOHL.Grab.accept"),
            template: toFilePath("systems/sohl/templates/dialog/grab-confirm.hbs"),
            data: { itemName: escrow.items.find((item) => item._id === escrow.rootId)?.name },
        });
        if (!confirmed) return;
        const liveOffer = readOffer(target, offerId!);
        if (
            !authorized(actor, offer.initiatorUserId) ||
            JSON.stringify(liveOffer?.grab) !== JSON.stringify(escrow) ||
            escrow.sourceIds.some((id) => target.items.has(id)) ||
            flags(actor).getFlag("sohl", `grabAccepted.${offerId}`)
        )
            return;
        // A fixed id proves a retry only together with its escrow identity.
        // Check every destination before creating or mutating any item.
        for (const data of escrow.items) {
            const marker = (
                (data.flags as PlainObject | undefined)?.sohl as PlainObject | undefined
            )?.grab as { offerId?: string; sourceUuid?: string; sourceItemId?: string } | undefined;
            if (
                !marker ||
                marker.offerId !== offerId ||
                marker.sourceUuid !== target.uuid ||
                !marker.sourceItemId ||
                !escrow.sourceIds.includes(marker.sourceItemId)
            )
                throw new Error("Grab escrow item has no matching transfer identity");
            const existing = actor.items.get(data._id as string);
            if (existing) {
                const identity = flags(existing).getFlag("sohl", "grab") as typeof marker;
                if (
                    !identity ||
                    identity.offerId !== marker.offerId ||
                    identity.sourceUuid !== marker.sourceUuid ||
                    identity.sourceItemId !== marker.sourceItemId
                )
                    throw new Error("Grab destination id belongs to another item");
            }
        }
        const missing = escrow.items.filter((data) => !actor.items.has(data._id as string));
        const creationOptions = { keepId: true, shortcodeDedupe: true };
        if (missing.length)
            await actor.createEmbeddedDocuments(
                "Item",
                missing as Parameters<SohlActor["createEmbeddedDocuments"]>[1],
                creationOptions,
            );
        const parts = logic.body.structure.parts;
        const free =
            parts.find(
                (part) =>
                    part.heldItemId === escrow.rootId && part.canHoldItem && !part.immobilized,
            ) ?? parts.find((part) => part.canHoldItem && !part.heldItemId && !part.immobilized);
        const root = actor.items.get(escrow.rootId);
        if (!root) throw new Error("Accepted Grab has no root item");
        const staleGrips = parts.filter((part) => part.heldItemId === root.id && part !== free);
        if (staleGrips.length)
            await logic.data.update(
                logic.body.structure.setPartFieldsUpdate(
                    staleGrips.map((part) => ({
                        index: part.index,
                        changes: { heldItemId: null },
                    })),
                ),
            );
        if (!free) {
            await actor.updateEmbeddedDocuments(
                "Item",
                escrow.items
                    .filter((data) => actor.items.has(data._id as string))
                    .map((data) => ({ _id: data._id as string, "system.isCarried": false })),
            );
        }
        if (free) {
            await actor.updateEmbeddedDocuments(
                "Item",
                [...new Set([...escrow.carriedIds, escrow.rootId])]
                    .filter((id) => actor.items.has(id))
                    .map((id) => ({ _id: id, "system.isCarried": true })),
            );
            await logic.data.update(
                logic.body.structure.setPartFieldsUpdate([
                    { index: free.index, changes: { heldItemId: root.id } },
                ]),
            );
        }
        await flags(actor).setFlag("sohl", `grabAccepted.${offerId}`, {
            itemId: root.id,
            held: !!free,
        });
    } finally {
        active.delete(key);
    }
}
