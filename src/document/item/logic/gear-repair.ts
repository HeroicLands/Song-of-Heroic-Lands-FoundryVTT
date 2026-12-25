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

import type { GearLogic } from "./GearLogic";
import { resolveAssocSkill } from "./resolveAssocSkill";
import type { SkillLogic } from "./SkillLogic";
import { SohlActionContext } from "@src/entity/action/SohlActionContext";
import { dialog, fvttLogicFromUuidSync } from "@src/core/FoundryHelpers";
import { toHTMLString } from "@src/utils/helpers";

/** Item identity supplied by a field-repair invocation. */
export interface FieldRepairScope {
    itemUuid?: string;
}

/**
 * Resolve the producing skill when the item has a repairable condition pool.
 * @param logic - Gear whose current condition and crafting inputs are examined.
 * @returns The owning actor's producing skill, or undefined when unavailable.
 */
export function repairSkill(logic: GearLogic): SkillLogic | undefined {
    const time = logic.data.craftTime;
    if (
        !logic.item.isOwner ||
        !logic.isDurabilityTracked ||
        logic.isDestroyed ||
        logic.durabilityWear <= 0 ||
        typeof time !== "number" ||
        !Number.isFinite(time) ||
        time < 0
    )
        return undefined;
    const skill = resolveAssocSkill(logic.actorLogic, logic.data.craftSkillCode, logic);
    return skill?.item.isOwner ? skill : undefined;
}

/**
 * Resolve the producer for field repair's one-point condition requirement.
 * @param logic - Gear whose current condition is examined.
 * @returns Its producing skill when exactly one point is lost.
 */
export function fieldRepairSkill(logic: GearLogic): SkillLogic | undefined {
    return logic.durabilityWear === 1 ? repairSkill(logic) : undefined;
}

/**
 * Offer the expense, test the producing skill and offer one-point restoration.
 * Both confirmations belong to the item owner. Only the last acceptance writes
 * current durability; labor remains a displayed figure for table adjudication.
 * @param logic - Gear receiving the owner's field-repair action.
 * @param context - Invocation identity and speaker; caller-supplied test values are ignored.
 * @returns Whether the accepting owner restored the current pool.
 */
export async function performFieldRepair(
    logic: GearLogic,
    context: SohlActionContext<FieldRepairScope>,
): Promise<boolean> {
    const uuid = context.scope?.itemUuid ?? logic.uuid;
    const live = () => uuid === logic.uuid && fvttLogicFromUuidSync(uuid) === logic;
    if (!live()) return false;
    const skill = fieldRepairSkill(logic);
    if (!skill) return false;
    const craftTime = logic.data.craftTime as number;
    const eligible = () =>
        live() && fieldRepairSkill(logic) === skill && logic.data.craftTime === craftTime;
    const buttons = [
        {
            action: "accept",
            label: sohl.i18n.localize("SOHL.Gear.Action.fieldRepair"),
            default: true,
        },
        { action: "cancel", label: sohl.i18n.localize("SOHL.SohlItemBaseLogic.delete.no") },
    ];
    const expense = await dialog({
        title: sohl.i18n.localize("SOHL.Gear.Action.fieldRepair"),
        content: toHTMLString("<p>{{expense}}</p>"),
        data: {
            hours: craftTime * 0.1,
            expense: sohl.i18n.format("SOHL.Gear.fieldRepairExpense", { hours: craftTime * 0.1 }),
        },
        buttons,
    });
    if (expense?.action !== "accept" || !eligible()) return false;
    const result = await skill.successValueTest(
        new SohlActionContext({
            speaker: context.speaker ?? skill.speaker,
            noChat: context.noChat,
            scope: {},
        }),
    );
    if (!result || !Number.isFinite(result.targetValue) || result.targetValue < 1 || !eligible())
        return false;
    const acceptance = await dialog({
        title: sohl.i18n.localize("SOHL.Gear.Action.fieldRepair"),
        content: toHTMLString("<p>{{offer}}</p>"),
        data: { offer: sohl.i18n.localize("SOHL.Gear.fieldRepairRestore") },
        buttons,
    });
    if (acceptance?.action !== "accept" || !eligible()) return false;
    const current = logic.currentDurability;
    if (current === undefined) return false;
    await logic.data.update({
        "system.durabilityValue": Math.min(current + 1, logic.maxDurability.effective),
    });
    return true;
}
