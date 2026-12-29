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

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { parse } from "yaml";
import { describe, expect, it, vi } from "vitest";
import { Items } from "@heroiclands/package-build/sohl/items";
import { loadPackConfig } from "@heroiclands/package-build/engine/pack-config";
import { ITEM_BUILDERS as stock } from "@heroiclands/package-build/sohl/item-builders";
import { ITEM_BUILDERS as localBuilders } from "../../utils/item-builders.mjs";
import { WeaponGearLogic } from "@src/document/item/logic/WeaponGearLogic";
import { ContainerGearLogic } from "@src/document/item/logic/ContainerGearLogic";
import { MiscGearLogic } from "@src/document/item/logic/MiscGearLogic";
import { ITEM_KIND } from "@src/utils/constants";
import { makeItemLogic } from "@tests/mocks/logicHarness";
const ITEM_BUILDERS = localBuilders as typeof stock;
const gearTypes = [
    "armorgear",
    "containergear",
    "miscgear",
    "projectilegear",
    "weapongear",
    "concoctiongear",
];
function notes(dir: string): any[] {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) return notes(file);
        if (!entry.name.endsWith(".md")) return [];
        const text = readFileSync(file, "utf8");
        if (!text.startsWith("---\n")) return [];
        return [{ fm: parse(text.slice(4, text.indexOf("\n---", 4))), file }];
    });
}
const fixtureSetting = "tests/fixtures/test-setting";
const corpus = notes(fixtureSetting);
const skillRecords = notes("assets/content")
    .map(({ fm }) => fm)
    .filter((fm) => fm.type === "skill");
function compilerFor(records = skillRecords): Items {
    const compiler = new Items({
        contentBase: fixtureSetting,
        dest: "build/test-gear-craft",
        skipDirectories: [],
        packSystem: "sohl",
        corpus: { config: loadPackConfig(), records },
    });
    vi.spyOn(compiler, "artPath").mockReturnValue(null);
    return compiler;
}
function build(fm: any, type = "weapongear"): any {
    return ITEM_BUILDERS[type].system(fm);
}
describe("declared gear crafting projection", () => {
    it.each(gearTypes)("projects producer inputs for %s with ordered secondaries", (type) => {
        const output = build(
            {
                subType: type === "projectilegear" ? "arrow" : "potion",
                data: { craft: { skill: "wpnc", secondary: ["mtlc", "mnrl"] } },
            },
            type,
        );
        expect(output).toMatchObject({
            craftCost: null,
            craftTime: null,
            craftSkillCode: "wpnc",
            craftSecondarySkillCodes: ["mtlc", "mnrl"],
        });
    });
    it.each(["block", "default", "override"])(
        "isolates secondary arrays for %s inputs across builds and authored data",
        (source) => {
            const fm =
                source === "block" ? { data: { craft: { secondary: ["mtlc", "mnrl"] } } }
                : source === "override" ?
                    {
                        data: { craft: { secondary: ["wpnc"] } },
                        sohl: { system: { craftSecondarySkillCodes: ["mnrl", "mtlc"] } },
                    }
                :   {};
            const authored = structuredClone(fm);
            const field = ITEM_BUILDERS.weapongear.fields.find(
                (field: any) => field.to === "craftSecondarySkillCodes",
            ) as any;
            const declaredDefault = [...field.default];
            const expected =
                source === "block" ? ["mtlc", "mnrl"]
                : source === "override" ? ["mnrl", "mtlc"]
                : [];
            const first = build(fm).craftSecondarySkillCodes;
            const second = build(fm).craftSecondarySkillCodes;
            expect(first).not.toBe(second);
            expect(first).not.toBe(field.default);
            expect(first).toEqual(expected);
            first.reverse();
            first.push("wpnc");
            expect(fm).toEqual(authored);
            expect(second).toEqual(expected);
            expect(build(fm).craftSecondarySkillCodes).toEqual(expected);
            expect(field.default).toEqual(declaredDefault);
        },
    );
    it("keeps absent, null, zero, and fractional numeric values distinct", () => {
        expect(build({})).toMatchObject({
            craftCost: null,
            craftTime: null,
            craftSkillCode: "",
            craftSecondarySkillCodes: [],
        });
        for (const value of [null, 0, 0.125, 240]) {
            expect(
                build({ sohl: { system: { craftCost: value, craftTime: value } } }),
            ).toMatchObject({ craftCost: value, craftTime: value });
        }
    });
    it("lets explicit system values win over even malformed producer inputs", () => {
        expect(
            build({
                data: { craft: { skill: 5, secondary: false } },
                sohl: {
                    system: {
                        craftSkillCode: "mtlc",
                        craftSecondarySkillCodes: [],
                        craftCost: null,
                        craftTime: 0,
                    },
                },
            }),
        ).toMatchObject({
            craftSkillCode: "mtlc",
            craftSecondarySkillCodes: [],
            craftCost: null,
            craftTime: 0,
        });
    });
    it.each([
        ["craftCost", -1],
        ["craftCost", "12"],
        ["craftTime", Infinity],
        ["craftTime", false],
        ["craftSkillCode", ""],
        ["craftSkillCode", null],
        ["craftSkillCode", "   "],
        ["craftSkillCode", 3],
        ["craftSecondarySkillCodes", null],
        ["craftSecondarySkillCodes", "mtlc"],
        ["craftSecondarySkillCodes", ["mtlc", " "]],
    ])("rejects malformed %s at its authored system path", (key, value) => {
        try {
            build({ sohl: { system: { [key as string]: value } } });
        } catch (error: any) {
            expect(error.message).toContain(key);
            expect(error.keyPath).toEqual(["sohl", "system", key]);
            return;
        }
        throw new Error("Expected invalid craft input to fail");
    });
    it("reports producer errors at the source craft path", () => {
        for (const [key, value] of [
            ["skill", " "],
            ["secondary", ["mtlc", 2]],
        ] as const) {
            try {
                build({ data: { craft: { [key]: value } } });
            } catch (error: any) {
                expect(error.keyPath).toEqual(["data", "craft", key]);
                continue;
            }
            throw new Error("Expected invalid producer input to fail");
        }
    });
    it("projects producer inputs from nonempty test-setting gear", () => {
        const gear = corpus.filter(({ fm }) => gearTypes.includes(fm.type));
        expect(gear.length).toBeGreaterThan(0);
        for (const { fm, file } of gear) {
            const system = build(fm, fm.type);
            expect(system.craftSkillCode, file).toBe(fm.data?.craft?.skill ?? "");
            expect(system.craftSecondarySkillCodes, file).toEqual(fm.data?.craft?.secondary ?? []);
        }
    });
    it.each([
        [
            "weapongear",
            "brdswd",
            ITEM_KIND.WEAPONGEAR,
            WeaponGearLogic,
            12,
            240,
            "wpnc",
            ["mtlc", "mnrl"],
        ],
        [
            "containergear",
            "backpk",
            ITEM_KIND.CONTAINERGEAR,
            ContainerGearLogic,
            18,
            30,
            "hide",
            [],
        ],
    ] as const)(
        "carries the %s %s fixture through the compiler into runtime data",
        (type, shortcode, kind, Logic, cost, time, skill, secondary) => {
            const matches = corpus.filter(
                ({ fm }) => fm.type === type && fm.shortcode === shortcode,
            );
            expect(matches).toHaveLength(1);
            const { fm } = matches[0];
            const compiler = compilerFor();
            const compiled = compiler.buildEntry({ ...fm, id: "geartestfixture01" }, "") as {
                type: string;
                system: Record<string, unknown>;
            };
            expect(compiled.type).toBe(kind);
            const logic = makeItemLogic(
                Logic as unknown as typeof WeaponGearLogic,
                kind,
                compiled.system,
            );
            logic.initialize();
            expect(logic.data).toMatchObject({
                craftCost: cost,
                craftTime: time,
                craftSkillCode: skill,
                craftSecondarySkillCodes: secondary,
            });
            expect(logic.item.update).not.toHaveBeenCalled();
        },
    );
    it.each([
        [{}, 25 / 6, 50 / 3],
        [{ craftCost: null }, null, 50 / 3],
        [{ craftTime: 0 }, 25 / 6, 0],
        [{ craftCost: 0, craftTime: 0.125 }, 0, 0.125],
    ])(
        "carries indexed rates and explicit overrides into runtime data: %j",
        (overrides, cost, time) => {
            const matches = corpus.filter(
                ({ fm }) => fm.type === "miscgear" && fm.shortcode === "beadsglass",
            );
            expect(matches).toHaveLength(1);
            const fm = structuredClone(matches[0].fm);
            Object.assign(fm.sohl.system, overrides);
            const original = structuredClone(fm);
            const records = structuredClone(skillRecords);
            const producers = records.filter((record) => record.shortcode === "glas");
            expect(producers).toHaveLength(1);
            producers[0].sohl.craft = {
                expense: { valuePerDay: 6, costPerDay: 2.5, hoursPerDay: 10 },
            };
            const compiler = compilerFor(records);
            const compiled = compiler.buildEntry({ ...fm, id: "geartestfixture01" }, "") as {
                system: Record<string, unknown>;
            };
            const logic = makeItemLogic(MiscGearLogic, ITEM_KIND.MISCGEAR, compiled.system);
            logic.initialize();
            if (cost === null) expect(logic.data.craftCost).toBeNull();
            else expect(logic.data.craftCost).toBeCloseTo(cost as number);
            expect(logic.data.craftTime).toBeCloseTo(time as number);
            expect(logic.data.craftSkillCode).toBe("glas");
            expect(logic.item.update).not.toHaveBeenCalled();
            expect(fm).toEqual(original);
        },
    );
    it("keeps expenses unknown for a declared producer without rates", () => {
        const { fm } = corpus.find(
            ({ fm }) => fm.type === "miscgear" && fm.shortcode === "beadsglass",
        );
        const records = structuredClone(skillRecords);
        const producers = records.filter((record) => record.shortcode === "glas");
        expect(producers).toHaveLength(1);
        delete producers[0].sohl.craft.expense;
        const compiled = compilerFor(records).buildEntry(
            { ...fm, id: "geartestfixture01" },
            "",
        ) as {
            system: Record<string, unknown>;
        };
        expect(compiled.system).toMatchObject({ craftCost: null, craftTime: null });
    });
    it("keeps the producer code and unknown expenses when no skill matches", () => {
        const { fm } = corpus.find(
            ({ fm }) => fm.type === "miscgear" && fm.shortcode === "beadsglass",
        );
        const compiled = compilerFor([]).buildEntry({ ...fm, id: "geartestfixture01" }, "");
        expect(compiled).toMatchObject({
            system: { craftSkillCode: "glas", craftCost: null, craftTime: null },
        });
    });
    it("keeps expenses unknown when two dependency packages supply the producer", () => {
        const { fm } = corpus.find(
            ({ fm }) => fm.type === "miscgear" && fm.shortcode === "beadsglass",
        );
        const producers = skillRecords.filter((record) => record.shortcode === "glas");
        expect(producers).toHaveLength(1);
        const producer = structuredClone(producers[0]);
        producer.sohl.craft = {
            expense: { valuePerDay: 6, costPerDay: 2.5, hoursPerDay: 10 },
        };
        const compiler = compilerFor([]);
        compiler.linkIndex = {
            foreign: new Map([
                ["first-sohl-skill-glas", producer],
                ["second-sohl-skill-glas", structuredClone(producer)],
            ]),
        };
        const compiled = compiler.buildEntry({ ...fm, id: "geartestfixture01" }, "");
        expect(compiled).toMatchObject({
            system: { craftSkillCode: "glas", craftCost: null, craftTime: null },
        });
    });
    it("refuses a GM-only producer for public output after compiling private output", () => {
        const { fm } = corpus.find(
            ({ fm }) => fm.type === "miscgear" && fm.shortcode === "beadsglass",
        );
        const producers = skillRecords.filter((record) => record.shortcode === "glas");
        expect(producers).toHaveLength(1);
        const producer = structuredClone(producers[0]);
        producer.tags = [...producer.tags, "gm"];
        producer.sohl.craft = {
            expense: { valuePerDay: 6, costPerDay: 2.5, hoursPerDay: 10 },
        };
        const compiler = compilerFor([producer]);
        compiler.populationAudience = "all";
        const compiled = compiler.buildEntry({ ...fm, id: "geartestfixture01" }, "") as {
            system: Record<string, unknown>;
        };
        expect(compiled.system.craftCost).toBeCloseTo(25 / 6);
        expect(compiled.system.craftTime).toBeCloseTo(50 / 3);
        compiler.populationAudience = "public";
        expect(() => compiler.buildEntry({ ...fm, id: "geartestfixture01" }, "")).toThrow(
            /Crafting skill.*glas.*not available to public output/,
        );
    });
    it("preserves frozen stock arrays and unrelated builder identities", () => {
        for (const [type, builder] of Object.entries(stock)) {
            if (type !== "affliction" && type !== "skill" && !gearTypes.includes(type))
                expect(ITEM_BUILDERS[type]).toBe(builder);
            if (gearTypes.includes(type)) {
                expect(Object.isFrozen(builder.fields)).toBe(true);
                expect(Object.isFrozen(ITEM_BUILDERS[type].fields)).toBe(true);
                expect(ITEM_BUILDERS[type].img).toBe(builder.img);
                expect(ITEM_BUILDERS[type].system).toBe(builder.system);
                expect(ITEM_BUILDERS[type].fields).toHaveLength(builder.fields.length);
                const described: Record<string, string> = {
                    durabilityBase:
                        "Base maximum durability; zero leaves condition untracked. A null current value means full.",
                    craftCost:
                        "Crafting expense in the setting's unit; an authored value takes precedence, otherwise derived from the producer's rates and base value, or null when unknown.",
                    valueBase: "Worth of one, in the setting's unit.",
                };
                for (const [index, field] of builder.fields.entries()) {
                    const local = ITEM_BUILDERS[type].fields[index];
                    const to = "to" in field ? String(field.to) : "";
                    if (Object.hasOwn(described, to)) {
                        expect(local).not.toBe(field);
                        expect(Object.isFrozen(local)).toBe(true);
                        expect(local).toEqual({ ...field, describe: described[to] });
                    } else {
                        expect(local).toBe(field);
                    }
                }
                for (const key of [
                    "craftCost",
                    "craftTime",
                    "craftSkillCode",
                    "craftSecondarySkillCodes",
                ]) {
                    const stockFields = builder.fields.filter((field: any) => field.to === key);
                    expect(stockFields).toHaveLength(1);
                    expect(
                        ITEM_BUILDERS[type].fields.filter((field: any) => field.to === key),
                    ).toEqual(
                        stockFields.map((field: any) =>
                            Object.hasOwn(described, field.to) ?
                                { ...field, describe: described[field.to] }
                            :   field,
                        ),
                    );
                }
            }
        }
    });
});
