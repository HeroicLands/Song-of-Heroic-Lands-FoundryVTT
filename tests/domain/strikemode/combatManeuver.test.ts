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
 * A skill's combat maneuvers: the runtime schema, the plain-ESM shape the
 * content build checks against, and the agreement between the two.
 *
 * The shape module keeps its own copy of the closed lists and of the key tree,
 * because the content build runs under bare `node` and cannot read the
 * TypeScript constants. These cases are what keep the copies equal: a key or a
 * value accepted on one side and refused on the other fails here.
 */

import { describe, it, expect } from "vitest";
import {
    combatManeuverSchemaFields,
    hasDistinctManeuverShortcodes,
} from "@src/entity/strikemode/combatManeuver";
import {
    COMBAT_MANEUVER_SHAPE,
    IMPACT_ASPECT_VALUES,
    LEAF_KINDS,
    REQUIRED_MANEUVER_KEYS,
    WEAPON_CATEGORY_VALUES,
    combatManeuverFindings,
} from "@src/entity/strikemode/combat-maneuver-shape.mjs";
import {
    ImpactAspectChoices,
    ImpactAspects,
    WeaponCategories,
    WeaponCategoryChoices,
} from "@src/utils/constants";

/** A schema field as the test harness builds it: options, plus sub-fields or an element. */
interface FieldLike {
    options: Record<string, any>;
    fields?: Record<string, FieldLike>;
    element?: FieldLike;
}

const SCHEMA = combatManeuverSchemaFields() as unknown as Record<string, FieldLike>;

/** Every key path the shape declares, leaves only, as dotted strings. */
function shapePaths(shape: Record<string, unknown>, prefix = ""): string[] {
    return Object.entries(shape).flatMap(([key, kind]) =>
        typeof kind === "string" ?
            [`${prefix}${key}`]
        :   shapePaths(kind as Record<string, unknown>, `${prefix}${key}.`),
    );
}

/** Every key path the schema declares, descending into `SchemaField`s only. */
function schemaPaths(fields: Record<string, FieldLike>, prefix = ""): string[] {
    return Object.entries(fields).flatMap(([key, field]) =>
        field.fields ? schemaPaths(field.fields, `${prefix}${key}.`) : [`${prefix}${key}`],
    );
}

/** The leaf kind the shape gives a dotted path. */
function kindAt(path: string): string {
    return path.split(".").reduce<any>((node, key) => node[key], COMBAT_MANEUVER_SHAPE) as string;
}

/** The schema field at a dotted path. */
function fieldAt(path: string): FieldLike {
    const [head, ...rest] = path.split(".");
    return rest.reduce<FieldLike>((field, key) => field.fields![key]!, SCHEMA[head!]!);
}

/** The worked examples: five maneuvers of one unarmed art. */
const FIVE = [
    {
        shortcode: "sweep",
        name: "Sweep",
        weaponCategory: ["trip"],
        aspects: [null],
        traits: { leverage: true },
    },
    {
        shortcode: "deflection",
        name: "Deflection",
        weaponCategory: ["limbblock"],
        aspects: [null],
        attack: { disabled: true },
        defense: { block: { modifier: 10 } },
    },
    {
        shortcode: "pointstrike",
        name: "Point Strike",
        weaponCategory: ["punch", "kick"],
        aspects: ["blunt"],
        addlTAs: { precision: 1 },
    },
    {
        shortcode: "lock",
        name: "Lock",
        weaponCategory: ["hold"],
        aspects: [null],
    },
    {
        shortcode: "choke",
        name: "Choke",
        weaponCategory: ["hold"],
        aspects: [null],
        defense: { counterstrike: { disabled: true, modifier: -5, successLevelMod: 0 } },
        spread: { modifier: -1.5 },
        impact: { modifier: 2 },
    },
];

describe("the shape module's closed lists equal the system's", () => {
    it("lists every weapon category, in the declared order", () => {
        expect([...WEAPON_CATEGORY_VALUES]).toEqual([...WeaponCategories]);
    });

    it("lists every impact aspect, in the declared order", () => {
        expect([...IMPACT_ASPECT_VALUES]).toEqual([...ImpactAspects]);
    });
});

describe("the shape module and the runtime schema declare the same maneuver", () => {
    it("declares the same key tree", () => {
        expect(shapePaths(COMBAT_MANEUVER_SHAPE).sort()).toEqual(schemaPaths(SCHEMA).sort());
    });

    it("gives every leaf a known kind", () => {
        for (const path of shapePaths(COMBAT_MANEUVER_SHAPE)) {
            expect(LEAF_KINDS).toContain(kindAt(path));
        }
    });

    it("requires exactly the keys the schema gives no default", () => {
        const required = Object.entries(SCHEMA)
            .filter(([, field]) => field.options.required === true)
            .map(([key]) => key);
        expect(required.sort()).toEqual(
            [...REQUIRED_MANEUVER_KEYS].filter((k) => k !== "weaponCategory").sort(),
        );
        // The category list has a default for the runtime, but a maneuver that
        // names none applies to nothing, so the content build requires it.
        expect(SCHEMA.weaponCategory!.options.initial).toEqual([]);
    });

    it.each(shapePaths(COMBAT_MANEUVER_SHAPE).filter((p) => kindAt(p) === "count"))(
        "holds %s to whole numbers of zero or more, initially 0",
        (path) => {
            expect(fieldAt(path).options).toMatchObject({ integer: true, min: 0, initial: 0 });
        },
    );

    it.each(shapePaths(COMBAT_MANEUVER_SHAPE).filter((p) => kindAt(p) === "integer"))(
        "holds %s to whole numbers, initially 0",
        (path) => {
            expect(fieldAt(path).options).toMatchObject({ integer: true, initial: 0 });
        },
    );

    it.each(shapePaths(COMBAT_MANEUVER_SHAPE).filter((p) => kindAt(p) === "boolean"))(
        "defaults %s to false",
        (path) => {
            expect(fieldAt(path).options.initial).toBe(false);
        },
    );

    it("lets spread move by a fraction", () => {
        expect(fieldAt("spread.modifier").options).toMatchObject({ integer: false, initial: 0 });
    });

    it.each(shapePaths(COMBAT_MANEUVER_SHAPE))(
        "gives %s a field of the shape's value kind",
        (path) => {
            const { ArrayField, BooleanField, NumberField, ObjectField, StringField } =
                foundry.data.fields;
            const field = fieldAt(path);
            switch (kindAt(path)) {
                case "shortcode":
                case "text":
                    expect(field).toBeInstanceOf(StringField);
                    expect(field.options).toMatchObject({ required: true, blank: false });
                    break;
                case "categories":
                    expect(field).toBeInstanceOf(ArrayField);
                    expect(field.element).toBeInstanceOf(StringField);
                    expect(field.element!.options.choices).toBe(WeaponCategoryChoices);
                    break;
                case "aspects":
                    expect(field).toBeInstanceOf(ArrayField);
                    expect(field.element).toBeInstanceOf(StringField);
                    expect(field.element!.options).toMatchObject({ nullable: true });
                    expect(field.element!.options.choices).toBe(ImpactAspectChoices);
                    break;
                case "map":
                    expect(field).toBeInstanceOf(ObjectField);
                    break;
                case "boolean":
                    expect(field).toBeInstanceOf(BooleanField);
                    break;
                case "integer":
                case "count":
                    expect(field).toBeInstanceOf(NumberField);
                    expect(field.options.integer).toBe(true);
                    break;
                case "number":
                    expect(field).toBeInstanceOf(NumberField);
                    expect(field.options.integer).not.toBe(true);
                    break;
                default:
                    throw new Error(`${path}: unknown leaf kind ${kindAt(path)}`);
            }
        },
    );
});

describe("combatManeuverSchemaFields", () => {
    it("closes the category list on the weapon categories", () => {
        expect(SCHEMA.weaponCategory!.element!.options).toMatchObject({
            blank: false,
            choices: WeaponCategoryChoices,
        });
    });

    it("closes the aspect list on the impact aspects and admits null for a harmless mode", () => {
        expect(SCHEMA.aspects!.element!.options).toMatchObject({
            nullable: true,
            blank: false,
            choices: ImpactAspectChoices,
            initial: null,
        });
        expect(SCHEMA.aspects!.options.initial).toEqual([]);
    });

    it("refuses a malformed shortcode", () => {
        const validate = SCHEMA.shortcode!.options.validate;
        expect(validate("charissahold")).toBe(true);
        expect(validate("Charissa-Hold")).toBe(false);
        expect(validate("")).toBe(false);
    });

    it("keeps traits a free map, empty by default", () => {
        expect(SCHEMA.traits!.options.initial).toEqual({});
    });
});

describe("hasDistinctManeuverShortcodes", () => {
    it("accepts distinct shortcodes and an empty list", () => {
        expect(hasDistinctManeuverShortcodes(FIVE)).toBe(true);
        expect(hasDistinctManeuverShortcodes([])).toBe(true);
    });

    it("refuses a repeated shortcode", () => {
        expect(hasDistinctManeuverShortcodes([{ shortcode: "lock" }, { shortcode: "lock" }])).toBe(
            false,
        );
    });
});

describe("combatManeuverFindings", () => {
    it("accepts the worked examples", () => {
        expect(combatManeuverFindings(FIVE)).toEqual([]);
    });

    it("accepts an absent block and an empty list", () => {
        expect(combatManeuverFindings(undefined)).toEqual([]);
        expect(combatManeuverFindings(null)).toEqual([]);
        expect(combatManeuverFindings([])).toEqual([]);
    });

    it("accepts an empty aspect list, which matches every aspect", () => {
        expect(
            combatManeuverFindings([
                { shortcode: "tempo", name: "Tempo Form", weaponCategory: ["sword"], aspects: [] },
            ]),
        ).toEqual([]);
    });

    it.each([
        ["a map in place of the list", { shortcode: "x" }, []],
        ["a scalar maneuver", ["sweep"], [0]],
        ["a missing name", [{ shortcode: "x", weaponCategory: ["trip"] }], [0]],
        ["a missing shortcode", [{ name: "X", weaponCategory: ["trip"] }], [0]],
        ["a missing category list", [{ shortcode: "x", name: "X" }], [0]],
        [
            "a malformed shortcode",
            [{ shortcode: "Sweep-1", name: "X", weaponCategory: ["trip"] }],
            [0, "shortcode"],
        ],
        ["a blank name", [{ shortcode: "x", name: " ", weaponCategory: ["trip"] }], [0, "name"]],
        [
            "a single category in place of a list",
            [{ shortcode: "x", name: "X", weaponCategory: "trip" }],
            [0, "weaponCategory"],
        ],
        [
            "an empty category list",
            [{ shortcode: "x", name: "X", weaponCategory: [] }],
            [0, "weaponCategory"],
        ],
        [
            "an unknown category",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip", "unarmed"] }],
            [0, "weaponCategory", 1],
        ],
        [
            "an unknown aspect",
            [{ shortcode: "x", name: "X", weaponCategory: ["sword"], aspects: ["slashing"] }],
            [0, "aspects", 0],
        ],
        [
            "a scalar aspect",
            [{ shortcode: "x", name: "X", weaponCategory: ["sword"], aspects: "edged" }],
            [0, "aspects"],
        ],
        [
            "an undeclared key",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip"], categories: ["trip"] }],
            [0, "categories"],
        ],
        [
            "an undeclared nested key",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip"], defense: { parry: {} } }],
            [0, "defense", "parry"],
        ],
        [
            "a negative Tactical Advantage count",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip"], addlTAs: { impact: -1 } }],
            [0, "addlTAs", "impact"],
        ],
        [
            "a fractional attack modifier",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip"], attack: { modifier: 2.5 } }],
            [0, "attack", "modifier"],
        ],
        [
            "a non-boolean disabled flag",
            [
                {
                    shortcode: "x",
                    name: "X",
                    weaponCategory: ["trip"],
                    defense: { block: { disabled: "yes" } },
                },
            ],
            [0, "defense", "block", "disabled"],
        ],
        [
            "a non-numeric spread modifier",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip"], spread: { modifier: "-1" } }],
            [0, "spread", "modifier"],
        ],
        [
            "a trait list in place of a map",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip"], traits: ["leverage"] }],
            [0, "traits"],
        ],
        [
            "a scalar in place of a nested map",
            [{ shortcode: "x", name: "X", weaponCategory: ["trip"], attack: 5 }],
            [0, "attack"],
        ],
    ])("refuses %s, located at the offending key", (_label, value, path) => {
        const findings = combatManeuverFindings(value);
        expect(findings.length).toBeGreaterThan(0);
        expect(findings[0]!.path).toEqual(path);
        expect(findings[0]!.message).toMatch(/^combatManeuvers/);
    });

    it("refuses a shortcode another maneuver of the skill carries, at the second one", () => {
        const findings = combatManeuverFindings([
            { shortcode: "lock", name: "Lock", weaponCategory: ["hold"] },
            { shortcode: "lock", name: "Choke", weaponCategory: ["hold"] },
        ]);
        expect(findings).toHaveLength(1);
        expect(findings[0]!.path).toEqual([1, "shortcode"]);
        expect(findings[0]!.message).toContain('"lock"');
    });

    it("names the authored value and the closed list in an unknown-category finding", () => {
        const [finding] = combatManeuverFindings([
            { shortcode: "x", name: "X", weaponCategory: ["unarmed"] },
        ]);
        expect(finding!.message).toContain('"unarmed"');
        expect(finding!.message).toContain("limbblock");
    });

    it("reports every departure, in authored order", () => {
        const findings = combatManeuverFindings([
            { shortcode: "x", name: "", weaponCategory: ["fist"], extra: 1 },
        ]);
        expect(findings.map((f) => f.path)).toEqual([
            [0, "name"],
            [0, "weaponCategory", 0],
            [0, "extra"],
        ]);
    });
});
