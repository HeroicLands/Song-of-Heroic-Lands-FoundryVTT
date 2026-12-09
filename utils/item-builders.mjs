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

import { ITEM_BUILDERS as stockBuilders } from "@heroiclands/package-build/sohl/item-builders";
import { buildFromFields } from "@heroiclands/package-build/engine/field-spec";
import { resolveFieldValue } from "@heroiclands/package-build/engine/system-block";
import {
    parseSimpleRollExpression,
    simpleRollExpressionRange,
} from "../src/entity/roll/parseSimpleRollFormula.mjs";
import { combatManeuverFindings } from "../src/entity/strikemode/combat-maneuver-shape.mjs";

const durationFields = new Set([
    "onsetDurationFormula",
    "healingCheckDurationFormula",
    "resolutionDurationFormula",
]);

/** Validate only Affliction's approved arithmetic dice grammar, without rolling dice. */
function durationRead(field) {
    return (raw, context) => {
        const value = field.read ? field.read(raw, context) : raw;
        if (value == null) return value;
        try {
            const ast = parseSimpleRollExpression(value);
            const { min, max } = simpleRollExpressionRange(ast);
            if (
                max < 0 ||
                !Number.isFinite(min) ||
                !Number.isFinite(max) ||
                Math.abs(min) > Number.MAX_SAFE_INTEGER ||
                Math.abs(max) > Number.MAX_SAFE_INTEGER ||
                (min === max && !Number.isSafeInteger(min))
            ) {
                throw new Error("Duration must have a possible nonnegative whole safe total");
            }
        } catch (cause) {
            const error = new Error(
                `Invalid affliction ${field.to}: ${JSON.stringify(value)} (${cause.message})`,
                { cause },
            );
            // The compiler resolves this key against the current note and emits
            // a source path/line finding. Reuse its canonical resolution order.
            const { from } = resolveFieldValue(field, context.fm);
            error.keyPath =
                from === "system" ? ["sohl", "system", field.to]
                : Object.hasOwn(context.fm, field.name) ? [field.name]
                : field.name.split(".");
            throw error;
        }
        return value;
    };
}

const fields = Object.freeze(
    stockBuilders.affliction.fields.map((field) =>
        durationFields.has(field.to) ?
            Object.freeze({
                ...field,
                shape: "dice and seconds with arithmetic operators and parentheses",
                read: durationRead(field),
            })
        :   field,
    ),
);

/**
 * The authored YAML path of a field's resolved value, for a located finding:
 * the system-block destination, the in-block key, or the shared top-level key.
 */
function authoredKeyPath(field, { fm, from, block }) {
    if (from === "system") return [block, "system", ...field.to.split(".")];
    if (from === "block") {
        return [
            block,
            ...(Object.hasOwn(fm[block], field.name) ? [field.name] : field.name.split(".")),
        ];
    }
    return field.name.split(".");
}

/** A skill's combat maneuvers, refused at the first departure from their shape. */
const combatManeuversField = Object.freeze({
    name: "combatManeuvers",
    to: "combatManeuvers",
    kind: "list",
    shape: "list of combat maneuvers, each with a unique `shortcode`",
    default: [],
    validate: (value, context) => {
        const [first] = combatManeuverFindings(value);
        if (!first) return;
        const error = new Error(`Invalid skill ${first.message}`);
        error.keyPath = [...authoredKeyPath(context.field, context), ...first.path];
        throw error;
    },
    // A fresh list per note, so no two compiled skills share the default.
    read: (raw) => (raw == null || raw.length === 0 ? [] : raw),
    describe:
        "The combat maneuvers the skill teaches: ways of using a strike mode whose weapon category and impact aspect they match.",
});

const skillFields = Object.freeze([...stockBuilders.skill.fields, combatManeuversField]);

// Describe condition and the price fields without replacing the stock compiler
// used for expense derivation. The craftCost and valueBase descriptions state
// the setting's unit where the stock wording names a coin; a stock description
// that already matches makes its override redundant.
const gearDescriptions = Object.freeze({
    durabilityBase:
        "Base maximum durability; zero leaves condition untracked. A null current value means full.",
    craftCost:
        "Crafting expense in the setting's unit; an authored value takes precedence, otherwise derived from the producer's rates and base value, or null when unknown.",
    valueBase: "Worth of one, in the setting's unit.",
});

const gearTypes = [
    "armorgear",
    "containergear",
    "miscgear",
    "projectilegear",
    "weapongear",
    "concoctiongear",
];

const gearBuilders = Object.fromEntries(
    gearTypes.map((type) => {
        const gearFields = Object.freeze(
            stockBuilders[type].fields.map((field) =>
                Object.hasOwn(gearDescriptions, field.to) ?
                    Object.freeze({
                        ...field,
                        describe: gearDescriptions[field.to],
                    })
                :   field,
            ),
        );
        return [
            type,
            Object.freeze({
                ...stockBuilders[type],
                fields: gearFields,
            }),
        ];
    }),
);

/**
 * Keep stock gear compilation and condition descriptions while validating
 * Affliction durations and a skill's combat maneuvers.
 */
export const ITEM_BUILDERS = Object.freeze({
    ...stockBuilders,
    ...gearBuilders,
    skill: Object.freeze({
        ...stockBuilders.skill,
        fields: skillFields,
        system: buildFromFields(skillFields),
    }),
    affliction: Object.freeze({
        ...stockBuilders.affliction,
        fields,
        system: buildFromFields(fields),
    }),
});
