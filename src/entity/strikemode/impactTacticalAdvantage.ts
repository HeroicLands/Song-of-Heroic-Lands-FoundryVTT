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
 * The **Impact Tactical Advantage value** — what one Tactical Advantage spent
 * on Impact is worth behind a given strike.
 *
 * A combatant who wins an exchange by two or more Victory Stars earns Tactical
 * Advantages (Attack Resolution rules). One spent on **Impact** adds this
 * mode's value to the blow:
 *
 * > impact bonus = (Tactical Advantages spent on Impact) × (Impact TA value)
 *
 * The value belongs to the **aspect**, not to the attack, so one entry in
 * {@link IMPACT_TA_DEFAULT} retunes every weapon of that aspect at once:
 *
 * | Aspect   | Value |
 * | -------- | ----- |
 * | Blunt    | 3     |
 * | Edged    | 5     |
 * | Piercing | 4     |
 * | Fire     | 2     |
 *
 * A strike mode's `impTA` trait **replaces** that default rather than adding to
 * it: a cut authored at `impTA: 6` is worth 6 per Tactical Advantage instead of
 * edged's 5.
 *
 * **Nothing here spends a Tactical Advantage.** The system states the count and
 * the value and does the arithmetic when a player asks for it; which advantages
 * are spent, and on what, is the player's decision and the referee's award. So
 * {@link impactTacticalAdvantageBonus} takes the number spent as an argument and
 * answers `0` for none.
 */

import type { ImpactResult } from "@src/entity/result/ImpactResult";
import { entity } from "@src/entity/entityRegistry";
import { SimpleRoll } from "@src/entity/roll/SimpleRoll";
import type { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import { IMPACT_ASPECT, isImpactAspect, type ImpactAspect } from "@src/utils/constants";

/**
 * What one Tactical Advantage spent on Impact is worth, by the struck aspect.
 *
 * Keyed by {@link sohl.utils.IMPACT_ASPECT}, so the value is a property of the
 * aspect: changing an entry retunes every strike mode of that aspect that states
 * no override of its own.
 */
export const IMPACT_TA_DEFAULT: Record<ImpactAspect, number> = {
    [IMPACT_ASPECT.BLUNT]: 3,
    [IMPACT_ASPECT.EDGED]: 5,
    [IMPACT_ASPECT.PIERCING]: 4,
    [IMPACT_ASPECT.FIRE]: 2,
};

/** Delta abbreviation identifying an Impact Tactical Advantage contribution. */
export const IMPACT_TA_ABBREV = "ImpTA";

/**
 * What one Tactical Advantage spent on Impact is worth behind a strike mode:
 * its `impTA` trait where it states one, else the default for its aspect.
 *
 * An explicitly authored zero is an override yielding no bonus. Only a
 * missing numeric override falls back to the aspect default.
 *
 * The aspect is the one the mode declares ({@link StrikeModeBase.aspect}), so a
 * mode that does no damage and states no `impTA` has no value.
 *
 * @param sm - The strike mode delivering the blow.
 * @returns The value per Tactical Advantage, or `undefined` when the mode has
 *   no aspect or its aspect carries none.
 */
export function impactTacticalAdvantageValue(
    sm: Pick<StrikeModeBase, "traits" | "aspect">,
): number | undefined {
    const override = sm.traits?.impTA;
    if (typeof override === "number") return override;
    const aspect = sm.aspect;
    return isImpactAspect(aspect) ? IMPACT_TA_DEFAULT[aspect] : undefined;
}

/**
 * The impact a stated number of Impact Tactical Advantages adds to a strike.
 *
 * A spend of none — the only state the system assumes — is worth nothing, and a
 * fractional count floors, since advantages are spent whole.
 *
 * @param sm - The strike mode delivering the blow.
 * @param spent - How many Tactical Advantages the player is spending on Impact.
 * @returns The impact to add, `0` when nothing is spent or the aspect carries no
 *   value.
 */
export function impactTacticalAdvantageBonus(sm: StrikeModeBase, spent: number): number {
    const count = Math.floor(spent);
    if (!(count > 0)) return 0;
    return count * (impactTacticalAdvantageValue(sm) ?? 0);
}

/**
 * Replace a player-chosen Impact bonus while retaining the recorded damage dice.
 * @param original - Already-rolled impact snapshot, never mutated.
 * @param mode - Owning mode supplying its override or aspect default.
 * @param spent - Whole nonnegative count explicitly selected by the player.
 * @returns An adjusted snapshot with the named ImpTA contribution.
 * @throws When the count or resulting contribution is not finite and safe.
 */
export function applyImpactTacticalAdvantages(
    original: ImpactResult,
    mode: StrikeModeBase,
    spent: number,
): ImpactResult {
    if (!Number.isSafeInteger(spent) || spent < 0)
        throw new RangeError("Choose a whole nonnegative Impact TA count");
    const bonus = impactTacticalAdvantageBonus(mode, spent);
    if (!Number.isFinite(bonus)) throw new RangeError("Impact TA contribution must be finite");
    const previous = original.impactModifier.get(IMPACT_TA_ABBREV)?.numValue ?? 0;
    const modifier = original.impactModifier.clone({}, { parent: original.impactModifier.parent });
    modifier.delete(IMPACT_TA_ABBREV);
    if (bonus) modifier.add("SOHL.ImpactTA.bonus", IMPACT_TA_ABBREV, bonus);
    const roll = new SimpleRoll(
        {
            numDice: original.roll.numDice,
            dieFaces: original.roll.dieFaces,
            modifier: original.roll.modifier,
            expression: `(${original.roll.formula})+(${bonus - previous})`,
            rolls: [...original.roll.rolls],
        },
        { parent: original.parent },
    );
    return new entity.ImpactResult(
        {
            impactModifier: modifier,
            roll,
            speaker: original.speaker,
            label: original.label,
        },
        { parent: original.parent },
    );
}
