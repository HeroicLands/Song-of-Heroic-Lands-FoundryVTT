/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { GearLogic } from "./GearLogic";

/** Condition presentation shared by item properties, actor ledgers and print. */
export interface GearConditionView {
    /** Signed intrinsic Quality, independent of temporary modifiers. */
    quality: string;
    /** Tracked current/maximum, or a dash when the item is untracked. */
    durability: string;
    /** Localization key for the current condition state. */
    conditionKey: string;
    /** Existing effect breakdown for condition tooltips. */
    durabilityDeltaLabel: string;
    /** Whether to warn that a destroyed container needs human adjudication. */
    destroyedContainer: boolean;
}

/**
 * Present the condition getters without recalculating or persisting condition.
 * @param logic - Prepared gear logic; absent in incomplete preview contexts.
 * @returns Signed craftsmanship and condition labels for every gear surface.
 */
export function gearConditionView(logic?: GearLogic | null): GearConditionView {
    const quality = logic?.data?.qualityBase ?? 0;
    const tracked = !!logic?.isDurabilityTracked;
    return {
        quality: `${quality >= 0 ? "+" : ""}${quality}`,
        durability: tracked ? `${logic!.currentDurability}/${logic!.maxDurability.effective}` : "—",
        conditionKey:
            !tracked ? "SOHL.Gear.Condition.untracked"
            : logic?.isDestroyed ? "SOHL.Gear.Condition.destroyed"
            : logic?.durabilityWear === 0 ? "SOHL.Gear.Condition.full"
            : "SOHL.Gear.Condition.damaged",
        durabilityDeltaLabel: logic?.durability?.deltaLabel ?? "",
        destroyedContainer: logic?.data?.kind === "containergear" && !!logic.isDestroyed,
    };
}
