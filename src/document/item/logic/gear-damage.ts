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
import type { SohlActionContext } from "@src/entity/action/SohlActionContext";
import { dialog, fvttLogicFromUuidSync } from "@src/core/FoundryHelpers";
import { toHTMLString } from "@src/utils/helpers";

/** Parameters of an owner-accepted impact against one gear item. */
export interface GearDamageScope {
    /** The exact item the card offered to damage. */
    itemUuid: string;
    /** Observed opposing impact; no dice are rolled by the accepting action. */
    impact: number;
}

/**
 * Resolve the accepting item's current identity, ownership and usable pool.
 * @param logic - The exact logic instance receiving the action.
 * @param uuid - Item reference from the card or normal menu context.
 * @returns The current owned gear, or undefined when it cannot receive damage.
 */
function liveTarget(logic: GearLogic, uuid: string): GearLogic | undefined {
    if (!uuid || uuid !== logic.uuid) return undefined;
    const live = fvttLogicFromUuidSync<GearLogic>(uuid);
    if (live !== logic || !live.item.isOwner) return undefined;
    if (!live.isDurabilityTracked) {
        sohl.log.uiWarn("SOHL.Gear.damageUntracked");
        return undefined;
    }
    if (live.isDestroyed) {
        sohl.log.uiWarn("SOHL.Gear.damageDestroyed");
        return undefined;
    }
    return live;
}

/**
 * Apply a human-accepted impact to the item's live current pool, or prompt for
 * an impact when invoked from its normal menu. The only persistence is the
 * current condition field; every later acceptance reads the pool again.
 * @param logic - Gear whose owner invoked the action.
 * @param context - Menu context or pre-filled result-card parameters.
 * @returns Whether the accepted impact changed the current pool.
 */
export async function applyGearDamage(
    logic: GearLogic,
    context: SohlActionContext<Partial<GearDamageScope>>,
): Promise<boolean> {
    const suppliedImpact = context.scope?.impact;
    const uuid =
        suppliedImpact === undefined && !context.skipDialog ?
            (context.scope?.itemUuid ?? logic.uuid)
        :   context.scope?.itemUuid;
    if (typeof uuid !== "string" || !liveTarget(logic, uuid)) return false;
    let impact: unknown = suppliedImpact;
    if (impact === undefined) {
        if (context.skipDialog) return false;
        const answer = await dialog({
            title: sohl.i18n.localize("SOHL.Gear.Action.applyDamage"),
            content: toHTMLString(
                '<form><label>{{label}}<input type="number" name="impact" min="0" step="any" required></label></form>',
            ),
            data: { label: sohl.i18n.localize("SOHL.Gear.damageImpact") },
            buttons: [
                {
                    action: "apply",
                    label: sohl.i18n.localize("SOHL.Gear.Action.applyDamage"),
                    default: true,
                },
                { action: "cancel", label: sohl.i18n.localize("SOHL.SohlItemBaseLogic.delete.no") },
            ],
        });
        if (answer?.action !== "apply") return false;
        const raw = answer.data?.impact;
        impact = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : raw;
    }
    if (typeof impact !== "number" || !Number.isFinite(impact) || impact < 0) {
        sohl.log.uiWarn("SOHL.Gear.damageInvalidImpact");
        return false;
    }
    const live = liveTarget(logic, uuid);
    if (!live) return false;
    const current = live.currentDurability;
    if (current === undefined || current <= 0) return false;
    const next =
        impact > 2 * current ? 0
        : impact > current ? current - 1
        : current;
    if (next === current) return false;
    await live.data.update({ "system.durabilityValue": next });
    return true;
}
