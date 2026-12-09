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

import { readFileSync } from "node:fs";
import { parse } from "yaml";
import { describe, expect, it, vi } from "vitest";
import { Items } from "@heroiclands/package-build/sohl/items";
import { loadPackConfig } from "@heroiclands/package-build/engine/pack-config";
import { ITEM_BUILDERS as stock } from "@heroiclands/package-build/sohl/item-builders";
import { ITEM_BUILDERS } from "../../utils/item-builders.mjs";

const builders = ITEM_BUILDERS as Record<string, any>;
const shared = stock as Record<string, any>;
const gearTypes = [
    "armorgear",
    "containergear",
    "miscgear",
    "projectilegear",
    "weapongear",
    "concoctiongear",
];

describe("gear authoring fields", () => {
    it.each(gearTypes)("projects condition and crafting inputs for %s", (type) => {
        const build = builders[type].system;
        const subtype =
            type === "projectilegear" ? { subType: "arrow" }
            : type === "concoctiongear" ? { subType: "mundane" }
            : {};
        const fm = {
            ...subtype,
            sohl: {
                craft: { skill: "wpnc", secondary: ["mtlc", "mnrl"] },
                system: { durabilityValue: 0, craftCost: 0, craftTime: 0.125 },
            },
        };
        expect(build(fm)).toMatchObject({
            craftCost: 0,
            craftTime: 0.125,
            craftSkillCode: "wpnc",
            craftSecondarySkillCodes: ["mtlc", "mnrl"],
        });
        expect(build(subtype)).toMatchObject({
            craftCost: null,
            craftTime: null,
            craftSkillCode: "",
            craftSecondarySkillCodes: [],
        });
        expect(
            build({
                ...subtype,
                sohl: { system: { durabilityValue: null, craftCost: null, craftTime: 0 } },
            }),
        ).toMatchObject({ craftCost: null, craftTime: 0 });
        expect(builders[type].img).toBe(shared[type].img);
    });
    it("projects an authored current value through the registered compiler", () => {
        const note = readFileSync("tests/fixtures/test-setting/Weapons/Broadsword.md", "utf8");
        const fm = parse(note.slice(4, note.indexOf("\n---", 4)));
        const producer = {
            type: "skill",
            subType: "craft",
            shortcode: "wpnc",
            sohl: { craft: { expense: { valuePerDay: 6, costPerDay: 2.5, hoursPerDay: 10 } } },
        };
        const compiler = new Items({
            contentBase: "tests/fixtures/test-setting",
            dest: "build/test-gear-schema",
            skipDirectories: [],
            packSystem: "sohl",
            corpus: { config: loadPackConfig(), records: [producer] },
        });
        vi.spyOn(compiler, "artPath").mockReturnValue(null);
        for (const durabilityValue of [null, 0, 7]) {
            const input = structuredClone(fm);
            Object.assign(input.sohl.system, {
                durabilityValue,
                craftCost: 0,
                craftTime: 0.125,
                qualityBase: -2,
            });
            const entry = compiler.buildEntry({ ...input, id: "gearschemafixture" }, "") as {
                system: Record<string, unknown>;
            };
            expect(entry.system).toMatchObject({
                durabilityValue,
                craftCost: 0,
                craftTime: 0.125,
                qualityBase: -2,
                craftSkillCode: "wpnc",
                craftSecondarySkillCodes: ["mtlc", "mnrl"],
            });
        }
        const explicit = compiler.buildEntry(
            { ...structuredClone(fm), id: "gearschemafixture" },
            "",
        ) as {
            system: Record<string, unknown>;
        };
        expect(explicit.system).toMatchObject({ craftCost: 12, craftTime: 240 });
        // The weapon's category passes through from the system block unchanged.
        expect(explicit.system.weaponCategory).toBe("sword");
        const derived = structuredClone(fm);
        delete derived.sohl.system.craftCost;
        delete derived.sohl.system.craftTime;
        derived.sohl.system.valueBase = 10;
        const compiled = compiler.buildEntry({ ...derived, id: "gearschemafixture" }, "") as {
            system: Record<string, unknown>;
        };
        expect(compiled.system.craftCost).toBeCloseTo(25 / 6);
        expect(compiled.system.craftTime).toBeCloseTo(50 / 3);
    });
    it.each([
        ["craftCost", -1],
        ["craftTime", Infinity],
        ["craftSkillCode", "   "],
        ["craftSecondarySkillCodes", ["mtlc", " "]],
    ])("rejects invalid %s input", (key, value) => {
        expect(() =>
            builders.weapongear.system({ sohl: { system: { [key as string]: value } } }),
        ).toThrow();
    });
    it("preserves an explicit system override and distinct secondary arrays", () => {
        const fm = {
            sohl: {
                craft: { secondary: ["mtlc"] },
                system: { craftSecondarySkillCodes: ["mnrl", "wpnc"] },
            },
        };
        const first = builders.weapongear.system(fm).craftSecondarySkillCodes;
        const second = builders.weapongear.system(fm).craftSecondarySkillCodes;
        expect(first).toEqual(["mnrl", "wpnc"]);
        expect(first).not.toBe(second);
        expect(fm.sohl.system.craftSecondarySkillCodes).toEqual(["mnrl", "wpnc"]);
        expect(ITEM_BUILDERS.affliction).not.toBe(stock.affliction);
        expect(builders.trauma).toBe(shared.trauma);
    });
});
