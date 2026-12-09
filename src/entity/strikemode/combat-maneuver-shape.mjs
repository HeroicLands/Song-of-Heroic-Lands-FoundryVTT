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
 * The authored shape of a skill's `combatManeuvers` block, and the check that
 * reports every way a note departs from it.
 *
 * Plain ESM, like `src/utils/shortcode-format.mjs`: the content build
 * (`utils/item-builders.mjs`) runs under bare `node` and reads these checks to
 * refuse an invalid block with a located finding, while the runtime schema in
 * `combatManeuver.ts` states the shape as Foundry fields.
 * `tests/domain/strikemode/combatManeuver.test.ts` holds the two key trees
 * equal, each leaf's kind equal to its field's type and options, and the
 * closed lists here equal to `WEAPON_CATEGORY` and `IMPACT_ASPECT`. The build
 * is the stricter side: it requires a non-empty `weaponCategory` list, which
 * the runtime schema defaults to empty, and it refuses an undeclared key,
 * which Foundry drops.
 *
 * A Foundry `SchemaField` drops a key it does not declare, so a maneuver key
 * spelled any other way would compile into no document and reach no reader.
 * The check therefore refuses every undeclared key, at every depth except
 * `traits`, which is a free map.
 *
 * @module combat-maneuver-shape
 */

import { isValidShortcode } from "../../utils/shortcode-format.mjs";

/**
 * The closed set of weapon categories, in the order `WEAPON_CATEGORY` declares
 * them: the weapon families, then one family per kind of natural weapon.
 */
export const WEAPON_CATEGORY_VALUES = Object.freeze([
    "axe",
    "bow",
    "club",
    "crossbow",
    "flail",
    "knife",
    "net",
    "polearm",
    "shield",
    "siege",
    "sling",
    "sword",
    "thrown",
    "whip",
    "punch",
    "kick",
    "headbutt",
    "bite",
    "grab",
    "hold",
    "press",
    "trip",
    "limbblock",
    "claw",
    "talon",
    "tail",
    "gore",
    "sting",
    "constrict",
    "breath",
    "trample",
]);

/** The closed set of impact aspects, in the order `IMPACT_ASPECT` declares them. */
export const IMPACT_ASPECT_VALUES = Object.freeze(["blunt", "edged", "piercing", "fire"]);

/**
 * The value kinds a maneuver leaf may hold.
 *
 * - `shortcode` — a well-formed shortcode, unique among the skill's maneuvers.
 * - `text` — a non-blank string.
 * - `categories` — a non-empty list of {@link WEAPON_CATEGORY_VALUES}.
 * - `aspects` — a list of {@link IMPACT_ASPECT_VALUES} or `null`; `null` names a
 *   strike mode that does no damage, and an empty list names every aspect.
 * - `map` — a free map, its keys unchecked.
 * - `boolean`, `integer`, `number` — as named; `count` is a whole number of
 *   zero or more.
 */
export const LEAF_KINDS = Object.freeze([
    "shortcode",
    "text",
    "categories",
    "aspects",
    "map",
    "boolean",
    "integer",
    "number",
    "count",
]);

/** The adjustments a maneuver makes to one kind of test. */
const TEST_ADJUSTMENT = Object.freeze({
    disabled: "boolean",
    modifier: "integer",
    successLevelMod: "integer",
});

/**
 * One combat maneuver, key by key. A string is a leaf of that
 * {@link LEAF_KINDS kind}; an object is a nested map of the same form.
 */
export const COMBAT_MANEUVER_SHAPE = Object.freeze({
    shortcode: "shortcode",
    name: "text",
    weaponCategory: "categories",
    aspects: "aspects",
    traits: "map",
    addlTAs: Object.freeze({
        impact: "count",
        action: "count",
        setup: "count",
        precision: "count",
    }),
    impact: Object.freeze({ modifier: "integer" }),
    spread: Object.freeze({ modifier: "number" }),
    attack: TEST_ADJUSTMENT,
    defense: Object.freeze({
        block: TEST_ADJUSTMENT,
        counterstrike: TEST_ADJUSTMENT,
    }),
});

/** The keys every maneuver states; every other key is optional. */
export const REQUIRED_MANEUVER_KEYS = Object.freeze(["shortcode", "name", "weaponCategory"]);

/**
 * A departure from the authored shape.
 * @typedef {object} ShapeFinding
 * @property {Array<string|number>} path - Where it is, relative to the value checked.
 * @property {string} message - What is wrong, naming the authored value.
 */

/** @param {unknown} value @returns {boolean} */
function isMap(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** @param {Array<string|number>} path @returns {string} */
function label(path) {
    return path.reduce(
        (out, step) => (typeof step === "number" ? `${out}[${step}]` : `${out}.${step}`),
        "combatManeuvers",
    );
}

/** @param {unknown} value @returns {string} */
function shown(value) {
    return typeof value === "string" ? `"${value}"` : JSON.stringify(value);
}

/**
 * Check one leaf against its kind.
 * @param {string} kind - One of {@link LEAF_KINDS}.
 * @param {unknown} value - The authored value.
 * @param {Array<string|number>} path - Where the value sits.
 * @returns {ShapeFinding[]} The findings, empty when the value fits.
 */
function leafFindings(kind, value, path) {
    const at = label(path);
    const finding = (message, where = path) => ({ path: where, message });
    switch (kind) {
        case "shortcode":
            return isValidShortcode(value) ?
                    []
                :   [
                        finding(
                            `${at} ${shown(value)} is not a shortcode of lowercase letters and digits`,
                        ),
                    ];
        case "text":
            return typeof value === "string" && value.trim() !== "" ?
                    []
                :   [finding(`${at} must be non-blank text, not ${shown(value)}`)];
        case "categories": {
            if (!Array.isArray(value)) {
                return [finding(`${at} must be a list of weapon categories, not ${shown(value)}`)];
            }
            if (value.length === 0) {
                return [
                    finding(
                        `${at} names no weapon category, so the maneuver applies to no strike mode`,
                    ),
                ];
            }
            return value.flatMap((entry, index) =>
                WEAPON_CATEGORY_VALUES.includes(entry) ?
                    []
                :   [
                        finding(
                            `${label([...path, index])} ${shown(entry)} is not a weapon category; expected one of ${WEAPON_CATEGORY_VALUES.join(", ")}`,
                            [...path, index],
                        ),
                    ],
            );
        }
        case "aspects": {
            if (!Array.isArray(value)) {
                return [finding(`${at} must be a list of impact aspects, not ${shown(value)}`)];
            }
            return value.flatMap((entry, index) =>
                entry === null || IMPACT_ASPECT_VALUES.includes(entry) ?
                    []
                :   [
                        finding(
                            `${label([...path, index])} ${shown(entry)} is not an impact aspect; expected null or one of ${IMPACT_ASPECT_VALUES.join(", ")}`,
                            [...path, index],
                        ),
                    ],
            );
        }
        case "map":
            return isMap(value) ? [] : [finding(`${at} must be a map, not ${shown(value)}`)];
        case "boolean":
            return typeof value === "boolean" ?
                    []
                :   [finding(`${at} must be true or false, not ${shown(value)}`)];
        case "integer":
            return Number.isInteger(value) ?
                    []
                :   [finding(`${at} must be a whole number, not ${shown(value)}`)];
        case "number":
            return typeof value === "number" && Number.isFinite(value) ?
                    []
                :   [finding(`${at} must be a number, not ${shown(value)}`)];
        case "count":
            return Number.isInteger(value) && value >= 0 ?
                    []
                :   [finding(`${at} must be a whole number of zero or more, not ${shown(value)}`)];
        default:
            throw new Error(`Unknown combat-maneuver leaf kind "${kind}"`);
    }
}

/**
 * Check an authored map against a shape, descending into nested maps.
 * @param {unknown} value - The authored map.
 * @param {object} shape - The shape it must fit.
 * @param {Array<string|number>} path - Where the map sits.
 * @returns {ShapeFinding[]} The findings, empty when the map fits.
 */
function mapFindings(value, shape, path) {
    if (!isMap(value))
        return [{ path, message: `${label(path)} must be a map, not ${shown(value)}` }];
    const out = [];
    for (const [key, entry] of Object.entries(value)) {
        const kind = shape[key];
        const where = [...path, key];
        if (kind === undefined) {
            out.push({
                path: where,
                message: `${label(where)} is not a combat-maneuver key; expected one of ${Object.keys(shape).join(", ")}`,
            });
        } else if (typeof kind === "string") {
            out.push(...leafFindings(kind, entry, where));
        } else {
            out.push(...mapFindings(entry, kind, where));
        }
    }
    return out;
}

/**
 * Every way an authored `combatManeuvers` value departs from its shape.
 *
 * An absent value (`undefined` or `null`) fits: a skill teaches no maneuvers.
 * Otherwise the value is a list of maps, each stating {@link
 * REQUIRED_MANEUVER_KEYS}, every key one {@link COMBAT_MANEUVER_SHAPE}
 * declares, and a shortcode no other maneuver of the skill carries.
 *
 * @param {unknown} value - The authored `combatManeuvers` value.
 * @returns {ShapeFinding[]} The findings in authored order, empty when it fits.
 */
export function combatManeuverFindings(value) {
    if (value == null) return [];
    if (!Array.isArray(value)) {
        return [
            {
                path: [],
                message: `combatManeuvers must be a list of maneuvers, not ${shown(value)}`,
            },
        ];
    }
    const out = [];
    const seen = new Set();
    value.forEach((maneuver, index) => {
        const path = [index];
        if (!isMap(maneuver)) {
            out.push({ path, message: `${label(path)} must be a map, not ${shown(maneuver)}` });
            return;
        }
        for (const key of REQUIRED_MANEUVER_KEYS) {
            if (maneuver[key] === undefined) {
                out.push({ path, message: `${label(path)} states no ${key}` });
            }
        }
        out.push(...mapFindings(maneuver, COMBAT_MANEUVER_SHAPE, path));
        const { shortcode } = maneuver;
        if (isValidShortcode(shortcode)) {
            if (seen.has(shortcode)) {
                out.push({
                    path: [...path, "shortcode"],
                    message: `${label([...path, "shortcode"])} "${shortcode}" is carried by another maneuver of the skill`,
                });
            }
            seen.add(shortcode);
        }
    });
    return out;
}
