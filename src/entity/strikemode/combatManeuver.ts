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

import {
    ImpactAspectChoices,
    WeaponCategoryChoices,
    type ImpactAspect,
    type WeaponCategory,
} from "@src/utils/constants";
import { isValidShortcode } from "@src/utils/shortcode-format.mjs";

/**
 * The adjustments a combat maneuver makes to one kind of test: an attack, a
 * block or a counterstrike.
 */
export interface CombatManeuverTestData {
    /** When `true`, the maneuver cannot be used for this kind of test. */
    disabled: boolean;
    /** Flat mastery-level modifier for the test. */
    modifier: number;
    /** Adjustment applied to the test's success level. */
    successLevelMod: number;
}

/**
 * One combat maneuver, as a skill persists it in `combatManeuvers`.
 *
 * A combat maneuver is a way of using a strike mode that the skill teaches. It
 * has no meaning on its own: it modifies the strike mode it is used with, and
 * it applies to a strike mode when **both** of these hold:
 *
 * - {@link weaponCategory} contains the strike mode's weapon category;
 * - {@link aspects} contains the strike mode's impact aspect, `null` standing
 *   for a mode that does no damage, or is empty, which matches every aspect.
 *
 * Using a maneuver is the player's choice, made for each test; the plain strike
 * mode is always the alternative.
 */
export interface CombatManeuverData {
    /** Identifies the maneuver among the skill's maneuvers. */
    shortcode: string;
    /** Display name of the maneuver (e.g., "Charissa Sweep"). */
    name: string;
    /** The weapon categories whose strike modes the maneuver applies to. */
    weaponCategory: WeaponCategory[];
    /**
     * The impact aspects of the strike modes the maneuver applies to. `null`
     * names a mode that does no damage; an empty list names every aspect.
     */
    aspects: (ImpactAspect | null)[];
    /** Rules no number expresses, each read by code. */
    traits: PlainObject;
    /** Extra Tactical Advantages earned on any winning exchange made with the maneuver. */
    addlTAs: {
        impact: number;
        action: number;
        setup: number;
        precision: number;
    };
    /** Adjustment to the impact of the strike mode the maneuver is used with. */
    impact: { modifier: number };
    /** Adjustment to the spread of the strike mode; negative is tighter placement. */
    spread: { modifier: number };
    /** Adjustments to an attack made with the maneuver. */
    attack: CombatManeuverTestData;
    /** Adjustments to a defense made with the maneuver. A missile strike mode takes none. */
    defense: {
        block: CombatManeuverTestData;
        counterstrike: CombatManeuverTestData;
    };
}

/**
 * Whether every maneuver in a list carries a shortcode no other one carries.
 *
 * @param maneuvers - The persisted maneuvers.
 * @returns `true` when the shortcodes are distinct.
 */
export function hasDistinctManeuverShortcodes(
    maneuvers: readonly { shortcode: string }[],
): boolean {
    return new Set(maneuvers.map((m) => m.shortcode)).size === maneuvers.length;
}

/**
 * Builds the schema fields for one test adjustment.
 *
 * @returns The `disabled`, `modifier` and `successLevelMod` fields.
 */
function testAdjustmentFields(): foundry.data.fields.DataSchema {
    const { BooleanField, NumberField } = foundry.data.fields;
    return {
        disabled: new BooleanField({ initial: false }),
        modifier: new NumberField({ integer: true, initial: 0 }),
        successLevelMod: new NumberField({ integer: true, initial: 0 }),
    };
}

/**
 * The schema fields of one combat maneuver, for the `SchemaField` element of a
 * skill's `combatManeuvers` array.
 *
 * Every field other than `shortcode`, `name` and `weaponCategory` defaults to a value
 * that changes nothing, so a maneuver states only what it alters. The content
 * build applies the same shape through
 * `src/entity/strikemode/combat-maneuver-shape.mjs` and refuses a block that
 * departs from it with a finding at the authored line.
 *
 * @returns The data-schema field definitions for one combat maneuver.
 */
export function combatManeuverSchemaFields(): foundry.data.fields.DataSchema {
    // Lazy access: foundry globals exist only when Foundry-side code calls
    // this; the module itself must load without them.
    const { ArrayField, NumberField, ObjectField, SchemaField, StringField } = foundry.data.fields;
    const count = () => new NumberField({ integer: true, min: 0, initial: 0 });
    return {
        shortcode: new StringField({
            required: true,
            blank: false,
            validate: (value: unknown) => isValidShortcode(value),
        }),
        name: new StringField({ required: true, blank: false }),
        weaponCategory: new ArrayField(
            new StringField({ blank: false, choices: WeaponCategoryChoices }),
            { initial: [] },
        ),
        aspects: new ArrayField(
            new StringField({
                nullable: true,
                blank: false,
                choices: ImpactAspectChoices,
                initial: null,
            }),
            { initial: [] },
        ),
        traits: new ObjectField({ initial: {} }),
        addlTAs: new SchemaField({
            impact: count(),
            action: count(),
            setup: count(),
            precision: count(),
        }),
        impact: new SchemaField({
            modifier: new NumberField({ integer: true, initial: 0 }),
        }),
        spread: new SchemaField({
            modifier: new NumberField({ integer: false, initial: 0 }),
        }),
        attack: new SchemaField(testAdjustmentFields()),
        defense: new SchemaField({
            block: new SchemaField(testAdjustmentFields()),
            counterstrike: new SchemaField(testAdjustmentFields()),
        }),
    };
}
