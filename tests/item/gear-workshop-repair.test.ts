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

import { afterEach, describe, expect, it, vi } from "vitest";
import { MiscGearLogic } from "@src/document/item/logic/MiscGearLogic";
import { SkillLogic } from "@src/document/item/logic/SkillLogic";
import { StructureLogic } from "@src/document/actor/logic/StructureLogic";
import { SohlActionContext } from "@src/entity/action/SohlActionContext";
import { SohlSpeaker } from "@src/core/logic/SohlSpeaker";
import { MasteryLevelModifier } from "@src/entity/modifier/MasteryLevelModifier";
import { SimpleRoll } from "@src/entity/roll/SimpleRoll";
import * as Helpers from "@src/core/FoundryHelpers";
import { makeActorLogic, makeItemLogic, makeMockActor } from "@tests/mocks/logicHarness";

function fixture(fields: Record<string, unknown> = {}, primary = 50, secondary = 50) {
    const actor = makeMockActor();
    const skill = (code: string, ml: number) => {
        const logic = makeItemLogic(
            SkillLogic,
            "skill",
            {
                masteryLevelBase: ml,
                subType: "lore",
                skillBaseFormula: "",
                initSkillMult: 1,
                improveFlag: false,
                combatCategory: "none",
            },
            { actor, shortcode: code, id: code },
        );
        logic.initialize();
        return logic;
    };
    const producer = skill("wpnc", primary),
        second = skill("mtlc", secondary);
    const logic = makeItemLogic(
        MiscGearLogic,
        "miscgear",
        {
            isCarried: false,
            quantity: 1,
            qualityBase: 0,
            durabilityBase: 10,
            durabilityValue: 5,
            craftTime: 240,
            craftSkillCode: "wpnc",
            craftSecondarySkillCodes: ["mtlc"],
            ...fields,
        },
        { actor, id: "repairgear" },
    );
    logic.initialize();
    const workshop = makeActorLogic(
        StructureLogic,
        "structure",
        { workshopRating: 5 },
        { id: "forge" },
    );
    const refs = new Map([logic, producer, second, workshop].map((l) => [l.uuid, l]));
    vi.spyOn(Helpers, "fvttLogicFromUuidSync").mockImplementation((uuid) => refs.get(uuid) as any);
    vi.spyOn(Helpers, "fvttWorldActors").mockReturnValue([workshop.actor]);
    vi.spyOn(Helpers, "fvttCurrentUser").mockReturnValue({ id: "crafter" } as any);
    vi.spyOn(SohlSpeaker.prototype, "isOwner", "get").mockReturnValue(true);
    const test = vi.spyOn(MasteryLevelModifier.prototype, "successTest");
    const prompt = vi.spyOn(Helpers, "dialog").mockImplementation(async (spec: any) => {
        if (spec.template?.includes("standard-test-dialog"))
            return {
                situationalModifier: 0,
                successLevelMod: 0,
                rollMode: "publicroll",
                breakTies: false,
            };
        if (spec.template?.includes("value-diamond-allocation"))
            return { action: "ok", data: { qualifiers: spec.data.earned, time: 0 } };
        if (spec.data?.workshops)
            return { action: "accept", data: { workshopUuid: workshop.uuid } };
        return { action: "accept" };
    });
    (logic.item.update as any).mockImplementation(async (payload: any) => {
        logic.data.durabilityValue = payload["system.durabilityValue"];
    });
    const run = (scope = {}) =>
        (logic as any).workshopRepair(
            new SohlActionContext({
                speaker: new SohlSpeaker({ user: "crafter" }),
                noChat: true,
                scope,
            }),
        );
    return { actor, logic, producer, second, workshop, refs, test, prompt, run };
}
afterEach(() => {
    vi.restoreAllMocks();
    SimpleRoll.clearForced();
});
describe("owner-directed workshop repair", () => {
    it.each([
        [95, -1, 5],
        [91, 0, 6],
        [21, 1, 7],
        [20, 2, 8],
    ])("adds two SV to actual roll %i", async (roll, level, sv) => {
        const f = fixture();
        SimpleRoll.forceValues(roll, 1, 1, 1, 1, 1);
        await f.run({ targetValue: 99, restoration: 99, priorTestResult: {} });
        const result = await f.test.mock.results[0].value;
        expect(result.successLevel).toBe(level);
        expect(result.targetValue).toBe(sv);
        expect(result.valueDiamonds).toBe(sv - 4);
        expect(f.producer.masteryLevel.effective).toBe(50);
        expect(f.producer.masteryLevel.index).toBe(5);
        expect(f.logic.item.update).toHaveBeenCalledOnce();
    });
    it("keeps the full +2 above the success-level ceiling and the five-diamond cap", async () => {
        const f = fixture({}, 90);
        SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
        await f.run();
        const result = await f.test.mock.results[0].value;
        expect(result.targetValue).toBe(12);
        expect(result.valueDiamonds).toBe(5);
    });
    it("secondary EML deltas change the roll target once, preserving primary Index/source", async () => {
        const f = fixture({}, 50, 70);
        SimpleRoll.forceValues(51, 1, 1, 1);
        await f.run();
        const result = await f.test.mock.results[0].value;
        expect(result.masteryLevelModifier.effective).toBe(60);
        expect(result.masteryLevelModifier.index).toBe(5);
        expect(result.targetValue).toBe(7);
        expect(f.producer.masteryLevel.effective).toBe(50);
        expect(f.second.masteryLevel.effective).toBe(70);
    });
    it.each([
        [0, 0],
        [1, 1],
        [2, 1],
        [3, 2],
        [4, 2],
        [5, 3],
    ])("records %i qualifier successes and restores %i", async (count, restored) => {
        const f = fixture({}, 90);
        SimpleRoll.forceValues(20, ...Array(count).fill(1), ...Array(5 - count).fill(9));
        await f.run();
        const offer = f.prompt.mock.calls.find(
            ([spec]: any) => spec.data?.restoration !== undefined,
        )?.[0] as any;
        expect(offer.data).toMatchObject({ restoration: restored, successes: count });
        if (!restored) expect(f.logic.item.update).not.toHaveBeenCalled();
        else {
            expect(offer.data).toMatchObject({ restoration: restored, successes: count });
            expect(offer.data.rolls).toEqual([
                ...Array(count).fill(1),
                ...Array(5 - count).fill(9),
            ]);
            expect(f.logic.item.update).toHaveBeenCalledExactlyOnceWith({
                "system.durabilityValue": 5 + restored,
            });
        }
        expect(SimpleRoll.forcedRemaining).toBe(0);
    });
    it("bounds restoration at the live maximum and refuses repeat after full", async () => {
        const f = fixture({ durabilityValue: 9 }, 90);
        SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
        await f.run();
        expect(f.logic.data.durabilityValue).toBe(10);
        await f.run();
        expect(f.test).toHaveBeenCalledOnce();
    });
    it.each([
        { durabilityBase: 0 },
        { durabilityValue: 0 },
        { durabilityValue: null },
        { craftTime: null },
        { craftSkillCode: "missing" },
        { craftSecondarySkillCodes: ["missing"] },
    ])("rejects %j", async (fields) => {
        const f = fixture(fields);
        await f.run();
        expect(f.test).not.toHaveBeenCalled();
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it("does not allocate or roll qualifiers without adjusted diamonds", async () => {
        const f = fixture({}, 20);
        SimpleRoll.forceValues(95, 1);
        await f.run();
        expect((await f.test.mock.results[0].value).targetValue).toBe(2);
        expect(
            f.prompt.mock.calls.some(([spec]: any) =>
                spec.template?.includes("value-diamond-allocation"),
            ),
        ).toBe(false);
        expect(SimpleRoll.forcedRemaining).toBe(1);
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it("requires secondary mastery and counts a repeated secondary only once", async () => {
        const f = fixture({ craftSecondarySkillCodes: ["mtlc", "mtlc"] }, 50, 70);
        SimpleRoll.forceValues(51, 1, 1, 1);
        await f.run();
        expect((await f.test.mock.results[0].value).masteryLevelModifier.effective).toBe(60);
        f.second.masteryLevel.setBase(0);
        expect((f.logic as any).canWorkshopRepair).toBe(false);
    });
    it.each([0, 6, 1.5, NaN])("rejects workshop rating %s before a test", async (rating) => {
        const f = fixture();
        f.workshop.data.workshopRating = rating;
        await f.run();
        expect(f.test).not.toHaveBeenCalled();
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it("rejects a non-Structure offered as a workshop", async () => {
        const f = fixture();
        f.refs.set(f.workshop.uuid, f.actor.logic as any);
        await f.run();
        expect(f.test).not.toHaveBeenCalled();
    });
    it.each(["rating", "deletion", "damage"])(
        "refuses changed %s during selection",
        async (change) => {
            const f = fixture();
            const original = f.prompt.getMockImplementation()!;
            f.prompt.mockImplementation(async (spec: any) => {
                const answer = await original(spec);
                if (spec.data?.workshops) {
                    if (change === "rating") f.workshop.data.workshopRating = 4;
                    if (change === "deletion") f.refs.delete(f.workshop.uuid);
                    if (change === "damage") f.logic.data.durabilityValue = 4;
                }
                return answer;
            });
            await f.run();
            expect(f.test).not.toHaveBeenCalled();
        },
    );
    it("rechecks changed sources after expense and before the test", async () => {
        const f = fixture();
        const original = f.prompt.getMockImplementation()!;
        f.prompt.mockImplementation(async (spec: any) => {
            if (spec.data?.hours !== undefined) f.logic.data.craftTime = 100;
            return original(spec);
        });
        await f.run();
        expect(f.test).not.toHaveBeenCalled();
    });
    it("revalidates after allocation before drawing any qualifier dice", async () => {
        const f = fixture({}, 90);
        const original = f.prompt.getMockImplementation()!;
        f.prompt.mockImplementation(async (spec: any) => {
            if (spec.template?.includes("value-diamond-allocation"))
                f.workshop.data.workshopRating = 4;
            return original(spec);
        });
        SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
        await f.run();
        expect(SimpleRoll.forcedRemaining).toBe(5);
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it("leaves diamonds unspent without automatically rolling", async () => {
        const f = fixture({}, 90);
        const original = f.prompt.getMockImplementation()!;
        f.prompt.mockImplementation(async (spec: any) =>
            spec.template?.includes("value-diamond-allocation") ?
                { action: "ok", data: { qualifiers: 0, time: 0 } }
            :   original(spec),
        );
        SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
        await f.run();
        expect(SimpleRoll.forcedRemaining).toBe(5);
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it("refuses a secondary modifier changed during allocation before drawing dice", async () => {
        const f = fixture({}, 90);
        const original = f.prompt.getMockImplementation()!;
        f.prompt.mockImplementation(async (spec: any) => {
            if (spec.template?.includes("value-diamond-allocation"))
                f.second.masteryLevel.add("Effect", "Effect", 10);
            return original(spec);
        });
        SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
        await f.run();
        expect(SimpleRoll.forcedRemaining).toBe(5);
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it.each([0, 0.25])(
        "displays finite crafting time %s and no material cost",
        async (craftTime) => {
            const f = fixture({ craftTime }, 90);
            SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
            await f.run();
            const expense = f.prompt.mock.calls.find(
                ([spec]: any) => spec.data?.hours !== undefined,
            )?.[0] as any;
            expect(expense.data.hours).toBe(craftTime * 0.1);
            expect(f.logic.quality.effective).toBe(0);
            expect(f.logic.maxDurability.effective).toBe(10);
            expect(f.workshop.data.update).not.toHaveBeenCalled();
        },
    );
    it("registers repair for set-down gear", () => {
        const f = fixture();
        const action = MiscGearLogic.defineIntrinsicActions().find(
            (a) => a.shortcode === "workshopRepair",
        );
        expect(action).toMatchObject({ executor: "workshopRepair" });
        expect(action?.trigger).not.toContain("isCarried");
        expect((f.logic as any).canWorkshopRepair).toBe(true);
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it.each(["selection", "expense", "allocation", "restoration"])(
        "canceling %s does not restore",
        async (phase) => {
            const f = fixture({}, 90);
            const original = f.prompt.getMockImplementation()!;
            f.prompt.mockImplementation(async (spec: any) => {
                if (
                    (phase === "selection" && spec.data?.workshops) ||
                    (phase === "expense" && spec.data?.hours !== undefined) ||
                    (phase === "allocation" &&
                        spec.template?.includes("value-diamond-allocation")) ||
                    (phase === "restoration" && spec.data?.restoration !== undefined)
                )
                    return null;
                return original(spec);
            });
            SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
            await f.run();
            expect(f.logic.item.update).not.toHaveBeenCalled();
            if (phase === "selection" || phase === "expense") expect(f.test).not.toHaveBeenCalled();
        },
    );
    it.each([
        "owner",
        "item",
        "producer",
        "secondary",
        "workshop",
        "rating",
        "maximum",
        "damage",
        "time",
    ])("rechecks %s after qualifier allocation", async (change) => {
        const f = fixture({}, 90);
        const original = f.prompt.getMockImplementation()!;
        f.prompt.mockImplementation(async (spec: any) => {
            if (spec.data?.restoration !== undefined) {
                if (change === "owner") (f.logic.item as any).isOwner = false;
                if (change === "item") f.refs.delete(f.logic.uuid);
                if (change === "producer") f.refs.delete(f.producer.uuid);
                if (change === "secondary") f.refs.delete(f.second.uuid);
                if (change === "workshop") f.refs.delete(f.workshop.uuid);
                if (change === "rating") f.workshop.data.workshopRating = 4;
                if (change === "maximum") f.logic.durability.add("Effect", "Effect", 2);
                if (change === "damage") f.logic.data.durabilityValue = 4;
                if (change === "time") f.logic.data.craftTime = 1;
            }
            return original(spec);
        });
        SimpleRoll.forceValues(20, 1, 1, 1, 1, 1);
        await f.run();
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
});
