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

/**
 * Governing mastery level — the pure, Foundry-free derivation of a strike
 * mode's Atk/Blk/CX rolls from the mastery level of the skill that governs it.
 *
 * A strike mode's own `attack`/`block`/`counterstrike` modifiers carry only its
 * flat Atk/Blk/CX deltas; the mastery level that makes them non-zero comes from
 * the governing skill. Both wielders of strike modes fold it in the same way:
 * a **weapon** (`WeaponGearLogic`) resolves the governing skill from each strike
 * mode's `assocSkillCode`, and a **combat technique** (`SkillLogic`) uses its own
 * mastery level (or an `assocSkillCode` override). The owning logic decides
 * *which* mastery level governs; this helper applies it.
 *
 * A test made with a combat maneuver is made against the skill that teaches
 * the maneuver: {@link rebaseGoverningMasteryLevel} moves the test's copy of
 * the modifier from the governing mastery level to that skill's.
 */

import { MeleeStrikeMode } from "@src/entity/strikemode/MeleeStrikeMode";
import type { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import type { MasteryLevelModifier } from "@src/entity/modifier/MasteryLevelModifier";

/**
 * Fold a governing mastery level into one combat modifier: the modifier adopts
 * the governing base, every labeled governing delta is replayed onto it, and a
 * disabled governing mastery level disables it. A modifier already disabled
 * keeps its own reason, so the reason the strike mode itself cannot be used
 * is never replaced by the governing skill's.
 *
 * @param mod - The combat modifier to drive.
 * @param governing - The governing skill's mastery-level modifier.
 */
export function applyGoverningToModifier(
    mod: MasteryLevelModifier,
    governing: MasteryLevelModifier,
): void {
    mod.addVM(governing, { includeBase: true });
    if (governing.disabled && !mod.disabled) mod.disabled = governing.disabled;
}

/**
 * Whether a combat modifier is disabled only because the mastery level that
 * governs it is. The fold in {@link applyGoverningToModifier} copies the
 * governing reason key and names no Active Effect, so a modifier carrying that
 * key with no effect name was disabled by the fold. A modifier an Active Effect
 * disabled names its effect, and a strike mode's own reasons (a destroyed
 * weapon, an unusable limb) use keys of their own, so neither reads as the
 * governing skill's.
 *
 * @param mod - The combat modifier.
 * @param governing - The mastery level that governs it.
 * @returns `true` when the governing mastery level is the only reason recorded.
 */
export function isDisabledByGoverning(
    mod: MasteryLevelModifier,
    governing: MasteryLevelModifier,
): boolean {
    return (
        !!governing.disabled &&
        mod.disabledReason === governing.disabledReason &&
        !mod.disabledByEffect
    );
}

/**
 * Fold a governing mastery level into a strike mode's combat rolls. The
 * `governing` modifier's base and its labeled deltas are merged into the strike
 * mode's `attack` (and, for a {@link MeleeStrikeMode}, its `block` and
 * `counterstrike`) via `addVM({ includeBase: true })`, so the strike mode's own
 * flat modifiers layer on top with the full derivation intact. A disabled
 * governing mastery level disables the derived rolls.
 *
 * @param sm - The strike mode whose combat rolls to drive.
 * @param governing - The governing skill's mastery-level modifier.
 */
export function applyGoverningMasteryLevel(
    sm: StrikeModeBase,
    governing: MasteryLevelModifier,
): void {
    const derived: MasteryLevelModifier[] = [sm.attack];
    if (sm instanceof MeleeStrikeMode) {
        derived.push(sm.defense.block, sm.defense.counterstrike);
    }
    for (const mod of derived) applyGoverningToModifier(mod, governing);
}

/**
 * Move a copy of a strike mode's combat modifier from the mastery level that
 * governs the mode to another one, such as the skill that teaches a combat
 * maneuver. The deltas `from` contributed are removed, a disabled state that
 * `from` alone caused is lifted ({@link isDisabledByGoverning}), and `to` is
 * then folded in by {@link applyGoverningToModifier}. Every other delta stays:
 * the mode's own `AtkMod`, `BlkMod` or `CtrMod` and any situational delta keep
 * their place beside the new derivation, and a reason the mode itself cannot
 * be used, such as a destroyed weapon or an Active Effect on the mode, keeps
 * the copy disabled.
 *
 * A delta counts as `from`'s when its name, abbrev, operator and value all
 * match one of `from`'s deltas. Call it on a test's own copy, never on a live
 * strike mode's modifier.
 *
 * @param mod - The copy of the combat modifier to move.
 * @param from - The mastery level that governs the mode, or `undefined` when
 *   none does and the modifier carries only the mode's own deltas.
 * @param to - The mastery level the test is made against.
 */
export function rebaseGoverningMasteryLevel(
    mod: MasteryLevelModifier,
    from: MasteryLevelModifier | undefined,
    to: MasteryLevelModifier,
): void {
    if (from) {
        for (const delta of from.deltas) {
            const own = mod.get(delta.abbrev);
            if (
                own &&
                own.name === delta.name &&
                own.op === delta.op &&
                own.value === delta.value
            ) {
                mod.delete(delta.abbrev);
            }
        }
        if (isDisabledByGoverning(mod, from)) mod.disabled = false;
    }
    applyGoverningToModifier(mod, to);
}
