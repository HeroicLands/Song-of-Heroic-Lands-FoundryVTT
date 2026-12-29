/*
 * This file is part of HeroicLands.
 * Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import type { MeleeStrikeMode } from "@src/entity/strikemode/MeleeStrikeMode";

/**
 * Derive a weapon's optional Hold attack without changing its damaging mode.
 * The caller supplies a collision-free runtime shortcode and localized name.
 * @param mode - Persisted weapon mode.
 * @param shortcode - Stable runtime alternative identity within the weapon.
 * @param name - Localized option name.
 * @returns A Hold mode that does no damage, so it states no impact aspect, or
 *   undefined without a melee entangle trait.
 */
export function entangleAlternative(
    mode: StrikeModeBase.Data,
    shortcode: string,
    name: string,
): MeleeStrikeMode.Data | undefined {
    if (mode.type !== "melee" || !mode.traits?.entangle) return undefined;
    const melee = mode as MeleeStrikeMode.Data;
    return {
        ...melee,
        shortcode,
        name,
        attack: { ...melee.attack },
        impactBase: { numDice: 0, die: null, modifier: 0, aspect: null },
        traits: {
            ...melee.traits,
            hold: true,
            take: false,
            // A mode with no aspect has no aspect default to fall back on, so
            // a weapon that states no value of its own takes the Hold's 3.
            impTA: typeof melee.traits?.impTA === "number" ? melee.traits.impTA : 3,
            strRoll: true,
            noStrMod: true,
            swung: false,
            entangle: false,
            envelop: false,
        },
        defense: {
            block: { ...melee.defense?.block },
            counterstrike: { ...melee.defense?.counterstrike },
        },
    };
}
