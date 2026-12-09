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
 * Combat maneuver matching and modifiers — the pure, Foundry-free part of using
 * a maneuver in a test.
 *
 * {@link offeredCombatManeuvers} answers which maneuvers a test may be made
 * with, and {@link testWithCombatManeuver} makes a test with the one the
 * player chose: against the skill that teaches it, with its deltas folded into
 * the test's modifiers. Nothing here chooses: an offer is a list for the
 * player, and the plain strike mode is always the alternative.
 */

import { isWeaponCategory, type ImpactAspect, type WeaponCategory } from "@src/utils/constants";
import type { MasteryLevelModifier } from "@src/entity/modifier/MasteryLevelModifier";
import type { ValueModifier } from "@src/entity/modifier/ValueModifier";
import { rebaseGoverningMasteryLevel } from "@src/entity/strikemode/governing";
import type {
    CombatManeuverData,
    CombatManeuverTestData,
} from "@src/entity/strikemode/combatManeuver";

/** The kinds of test a combat maneuver adjusts. */
export type CombatManeuverTestKind = "attack" | "block" | "counterstrike";

/** The kinds of test that strike: an attack and a counterstrike. */
export type CombatManeuverStrikeKind = "attack" | "counterstrike";

/**
 * The delta abbreviations a combat maneuver adds, one per modifier it adjusts.
 * They sit beside the strike mode's own `AtkMod`, `BlkMod` and `CtrMod`, so the
 * breakdown shows both and neither replaces the other. `successLevel` is the
 * abbrev of the maneuver's labeled success-level adjustment.
 */
export const COMBAT_MANEUVER_DELTA = {
    attack: "TchAtk",
    block: "TchBlk",
    counterstrike: "TchCtr",
    impact: "TchImp",
    successLevel: "TchSL",
} as const;

/** The disabled reason a maneuver sets on a test it refuses, per test kind. */
const DISABLED_REASON: Record<CombatManeuverTestKind, string> = {
    attack: "SOHL.CombatManeuver.Disabled.attack",
    block: "SOHL.CombatManeuver.Disabled.block",
    counterstrike: "SOHL.CombatManeuver.Disabled.counterstrike",
};

/** The facts about a strike mode that decide which maneuvers apply to it. */
export interface CombatManeuverModeFacts {
    /**
     * The mode's weapon category: its own, else its weapon's (see
     * {@link resolveWeaponCategory}). `undefined` when neither states one.
     */
    weaponCategory: WeaponCategory | undefined;
    /** The mode's impact aspect; `undefined` for a mode that does no damage. */
    aspect: ImpactAspect | undefined;
    /** Whether the mode is melee. A missile mode takes no defense test. */
    isMelee: boolean;
}

/** The parts of a live strike mode that the offer reads. */
export interface CombatManeuverStrikeMode {
    /** The category the mode states, if any. */
    weaponCategory: WeaponCategory | undefined;
    /** The mode's impact aspect; `undefined` for a mode that does no damage. */
    aspect: ImpactAspect | undefined;
    /** Whether the mode is melee. */
    isMelee: boolean;
    /**
     * The mode's parent logic: a weapon, which exposes `weaponCategory`, or a
     * combat technique; either exposes `actorLogic`.
     */
    parent?: unknown;
}

/** A skill that teaches combat maneuvers, reduced to what matching reads. */
export interface CombatManeuverSource {
    /** The skill's display name. */
    name: string;
    /** The skill's shortcode. */
    shortcode: string;
    /** The maneuvers the skill teaches. */
    combatManeuvers: readonly CombatManeuverData[];
}

/**
 * A maneuver the player chose for one test, the kind of that test and the
 * skill that teaches the maneuver.
 */
export interface ChosenCombatManeuver<K extends CombatManeuverTestKind = CombatManeuverTestKind> {
    /** The maneuver, as its skill persists it. */
    maneuver: CombatManeuverData;
    /** The kind of test it is used for. */
    testKind: K;
    /** Shortcode of the skill that teaches the maneuver; the test is made against it. */
    skillCode: string;
}

/**
 * A plain copy of a chosen maneuver, for a test result to carry: the choice
 * travels with the result to the other client and survives serialization, and
 * later changes to the teaching skill do not reach it.
 *
 * @param chosen - The maneuver the player chose.
 * @returns A copy holding only the maneuver, the test kind and the skill code.
 */
export function copyChosenCombatManeuver<K extends CombatManeuverTestKind>(
    chosen: ChosenCombatManeuver<K>,
): ChosenCombatManeuver<K> {
    return {
        maneuver: JSON.parse(JSON.stringify(chosen.maneuver)) as CombatManeuverData,
        testKind: chosen.testKind,
        skillCode: chosen.skillCode,
    };
}

/** A maneuver offered for a test, with the skill that teaches it. */
export interface OfferedCombatManeuver extends ChosenCombatManeuver {
    /** Display name of the skill that teaches the maneuver. */
    skillName: string;
}

/**
 * A test made with a chosen maneuver: the choice, and the two mastery levels
 * the test moves between. The caller resolves both from the actor: `teaching`
 * from the choice's `skillCode`, and `governing` as the strike mode's owner
 * resolves it (the mode's `assocSkillCode`, or a combat technique's own skill).
 */
export interface CombatManeuverTest<K extends CombatManeuverTestKind = CombatManeuverTestKind> {
    /** The maneuver the player chose. */
    chosen: ChosenCombatManeuver<K>;
    /** Mastery level of the skill that teaches the maneuver. */
    teaching: MasteryLevelModifier;
    /**
     * Mastery level that governs the strike mode in a plain test, or
     * `undefined` when no skill governs it.
     */
    governing?: MasteryLevelModifier;
}

/** The modifiers of one test that a chosen maneuver adjusts. */
export interface CombatManeuverTarget {
    /** The test's mastery-level modifier. */
    masteryLevel: MasteryLevelModifier;
    /**
     * The test's impact modifier. An attack and a counterstrike carry one; a
     * block does not, and a maneuver's impact adjustment does not apply to it.
     */
    impact?: ValueModifier;
}

/** The extra Tactical Advantages a maneuver earns, by what they are spent on. */
export type CombatManeuverTacticalAdvantages = CombatManeuverData["addlTAs"];

/**
 * The weapon category a strike mode belongs to: the category the mode states,
 * else the category of the weapon that carries it.
 *
 * @param modeCategory - The category the strike mode states, if any.
 * @param carrierCategory - The category of the weapon carrying the mode, if any.
 * @returns The resolved category, or `undefined` when neither states one.
 */
export function resolveWeaponCategory(
    modeCategory: unknown,
    carrierCategory: unknown,
): WeaponCategory | undefined {
    if (isWeaponCategory(modeCategory)) return modeCategory;
    if (isWeaponCategory(carrierCategory)) return carrierCategory;
    return undefined;
}

/**
 * Read the matching facts from a live strike mode. The carrier's category is
 * the `weaponCategory` of the mode's parent logic, which a weapon exposes and a
 * combat technique does not.
 *
 * @param mode - The strike mode, with its parent logic.
 * @returns The facts {@link combatManeuverMatches} reads.
 */
export function combatManeuverModeFacts(mode: CombatManeuverStrikeMode): CombatManeuverModeFacts {
    const carrier = (mode.parent as { weaponCategory?: unknown } | undefined)?.weaponCategory;
    return {
        weaponCategory: resolveWeaponCategory(mode.weaponCategory, carrier),
        aspect: mode.aspect,
        isMelee: mode.isMelee,
    };
}

/**
 * Whether a maneuver applies to a strike mode. Both must hold:
 *
 * - its `weaponCategory` list contains the mode's category. An empty list
 *   contains none, and a mode with no category matches no maneuver;
 * - its `aspects` list contains the mode's aspect, `null` standing for a mode
 *   that does no damage, or the list is empty, which matches every mode.
 *
 * @param maneuver - The maneuver.
 * @param facts - The strike mode's matching facts.
 * @returns `true` when the maneuver applies to the mode.
 */
export function combatManeuverMatches(
    maneuver: CombatManeuverData,
    facts: CombatManeuverModeFacts,
): boolean {
    if (!facts.weaponCategory || !maneuver.weaponCategory.includes(facts.weaponCategory)) {
        return false;
    }
    if (!maneuver.aspects.length) return true;
    return maneuver.aspects.includes(facts.aspect ?? null);
}

/**
 * The maneuver's adjustments for one kind of test.
 *
 * @param maneuver - The maneuver.
 * @param testKind - The kind of test.
 * @returns Its `attack`, `defense.block` or `defense.counterstrike` block.
 */
export function combatManeuverTestData(
    maneuver: CombatManeuverData,
    testKind: CombatManeuverTestKind,
): CombatManeuverTestData {
    switch (testKind) {
        case "block":
            return maneuver.defense.block;
        case "counterstrike":
            return maneuver.defense.counterstrike;
        default:
            return maneuver.attack;
    }
}

/**
 * Every maneuver the sources teach that a test of `testKind` with this strike
 * mode may be made with, in the order the skills and their lists give them.
 * A maneuver is offered when it matches the mode
 * ({@link combatManeuverMatches}) and is not disabled for the test kind. A
 * missile mode is offered nothing for a block or a counterstrike.
 *
 * The result is an offer for the player and never a selection: the plain
 * strike mode stays the alternative, and an empty list means the test is
 * made with the plain mode alone.
 *
 * @param facts - The strike mode's matching facts.
 * @param testKind - The kind of test being made.
 * @param sources - The skills of the character making the test.
 * @returns The offered maneuvers, each with its teaching skill.
 */
export function offeredCombatManeuvers(
    facts: CombatManeuverModeFacts,
    testKind: CombatManeuverTestKind,
    sources: Iterable<CombatManeuverSource>,
): OfferedCombatManeuver[] {
    if (testKind !== "attack" && !facts.isMelee) return [];
    const offered: OfferedCombatManeuver[] = [];
    for (const source of sources) {
        for (const maneuver of source.combatManeuvers) {
            if (!combatManeuverMatches(maneuver, facts)) continue;
            if (combatManeuverTestData(maneuver, testKind).disabled) continue;
            offered.push({
                skillCode: source.shortcode,
                skillName: source.name,
                testKind,
                maneuver,
            });
        }
    }
    return offered;
}

/**
 * The skills of an actor as maneuver sources: every skill logic, with the
 * maneuvers its `combatManeuvers` lists.
 *
 * @param actorLogic - The actor's logic, or nothing for an unowned item.
 * @returns One source per skill, in the actor's item order.
 */
export function combatManeuverSources(
    actorLogic:
        | {
              logicTypes: {
                  skill: readonly {
                      name: string;
                      data: { shortcode: string; combatManeuvers?: CombatManeuverData[] };
                  }[];
              };
          }
        | null
        | undefined,
): CombatManeuverSource[] {
    if (!actorLogic) return [];
    return actorLogic.logicTypes.skill.map((skill) => ({
        name: skill.name,
        shortcode: skill.data.shortcode,
        combatManeuvers: skill.data.combatManeuvers ?? [],
    }));
}

/**
 * The maneuvers offered for a test made with a live strike mode, drawn from
 * the skills of the actor who owns it. Composes
 * {@link combatManeuverModeFacts}, {@link combatManeuverSources} and
 * {@link offeredCombatManeuvers}.
 *
 * @param mode - The strike mode the test is made with.
 * @param testKind - The kind of test being made.
 * @returns The offered maneuvers; empty when the mode has no owning actor.
 */
export function strikeModeOfferedCombatManeuvers(
    mode: CombatManeuverStrikeMode,
    testKind: CombatManeuverTestKind,
): OfferedCombatManeuver[] {
    const actorLogic = (mode.parent as { actorLogic?: unknown } | undefined)?.actorLogic;
    return offeredCombatManeuvers(
        combatManeuverModeFacts(mode),
        testKind,
        combatManeuverSources(actorLogic as Parameters<typeof combatManeuverSources>[0]),
    );
}

/**
 * Fold a chosen maneuver's deltas into a test's modifiers:
 *
 * - its `modifier` for the test kind joins the mastery level as a
 *   {@link COMBAT_MANEUVER_DELTA} delta named for the maneuver (`TchAtk`,
 *   `TchBlk` or `TchCtr`);
 * - its `successLevelMod` for the test kind joins the mastery level as a
 *   labeled success-level adjustment named for the maneuver (`TchSL`), apart
 *   from the `successLevelMod` the test dialogs show and set;
 * - when the maneuver is disabled for the test kind, the mastery level is
 *   disabled with the maneuver's reason, unless it is already disabled;
 * - for an attack or a counterstrike, its `impact.modifier` joins the impact
 *   as a `TchImp` delta.
 *
 * A zero adjustment adds no delta. The spread adjustment is a number the test
 * is built with, so it goes through {@link combatManeuverSpread}.
 *
 * Call it on the test's own modifiers, never on a strike mode's: the choice
 * holds for one test. {@link testWithCombatManeuver} calls it after moving the
 * test to the teaching skill.
 *
 * @param target - The test's modifiers.
 * @param chosen - The maneuver the player chose, and the kind of test.
 */
export function applyCombatManeuver(
    target: CombatManeuverTarget,
    chosen: Pick<ChosenCombatManeuver, "maneuver" | "testKind">,
): void {
    const { maneuver, testKind } = chosen;
    const data = combatManeuverTestData(maneuver, testKind);
    const ml = target.masteryLevel;
    if (data.modifier) {
        ml.add(maneuver.name, COMBAT_MANEUVER_DELTA[testKind], data.modifier);
    }
    if (data.successLevelMod) {
        ml.addSuccessLevelAdjustment(
            maneuver.name,
            COMBAT_MANEUVER_DELTA.successLevel,
            data.successLevelMod,
        );
    }
    if (data.disabled && !ml.disabled) {
        ml.disabled = DISABLED_REASON[testKind];
    }
    if (testKind !== "block" && target.impact && maneuver.impact.modifier) {
        target.impact.add(maneuver.name, COMBAT_MANEUVER_DELTA.impact, maneuver.impact.modifier);
    }
}

/**
 * Make a test with a chosen maneuver. The test's mastery level is moved from
 * the mastery level that governs the strike mode to the teaching skill's, by
 * {@link sohl.entity.strikemode.rebaseGoverningMasteryLevel}, so the strike
 * mode's own `AtkMod`, `BlkMod` or `CtrMod` and any situational delta stay as
 * separate deltas. The maneuver's deltas then join through
 * {@link applyCombatManeuver}.
 *
 * Call it on the test's own modifiers, never on a strike mode's.
 *
 * @param target - The test's modifiers.
 * @param test - The choice and the mastery levels it moves between.
 */
export function testWithCombatManeuver(
    target: CombatManeuverTarget,
    test: CombatManeuverTest,
): void {
    rebaseGoverningMasteryLevel(target.masteryLevel, test.governing, test.teaching);
    applyCombatManeuver(target, test.chosen);
}

/**
 * The spread a test is made with when a maneuver adjusts it, floored at `0`.
 * Without a maneuver the spread is unchanged.
 *
 * @param spread - The strike's spread before the maneuver.
 * @param maneuver - The chosen maneuver, if any.
 * @returns The adjusted spread.
 */
export function combatManeuverSpread(spread: number, maneuver?: CombatManeuverData): number {
    if (!maneuver?.spread.modifier) return spread;
    return Math.max(0, spread + maneuver.spread.modifier);
}

/**
 * The extra Tactical Advantages a maneuver earns on an exchange. They are
 * earned on any win, a win too narrow to earn Tactical Advantages by itself
 * included, and on no other outcome. A Precision count is earned whatever the
 * maneuver's weapon categories.
 *
 * @param maneuver - The maneuver the exchange was made with, if any.
 * @param won - Whether the side using the maneuver won the exchange.
 * @returns The counts by what they are spent on; all `0` without a win or a maneuver.
 */
export function combatManeuverTacticalAdvantages(
    maneuver: CombatManeuverData | undefined,
    won: boolean,
): CombatManeuverTacticalAdvantages {
    if (!maneuver || !won) return { impact: 0, action: 0, setup: 0, precision: 0 };
    return { ...maneuver.addlTAs };
}
