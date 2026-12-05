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
import { dispatchChatCardAction } from "@src/document/chat/chat-card-dispatch";
import { MiscGearLogic } from "@src/document/item/logic/MiscGearLogic";
import { SkillLogic } from "@src/document/item/logic/SkillLogic";
import { SohlActionContext } from "@src/entity/action/SohlActionContext";
import { SohlSpeaker } from "@src/core/logic/SohlSpeaker";
import * as Helpers from "@src/core/FoundryHelpers";
import { makeItemLogic, makeMockActor } from "@tests/mocks/logicHarness";

function fixture(fields: Record<string, unknown> = {}) {
    const actor = makeMockActor();
    const skill = makeItemLogic(
        SkillLogic,
        "skill",
        {
            masteryLevelBase: 50,
            subType: "lore",
            skillBaseFormula: "",
            initSkillMult: 1,
            improveFlag: false,
            combatCategory: "none",
        },
        { actor, shortcode: "wpnc", id: "producer" },
    );
    skill.initialize();
    const logic = makeItemLogic(
        MiscGearLogic,
        "miscgear",
        {
            isCarried: false,
            quantity: 1,
            qualityBase: 0,
            durabilityBase: 10,
            durabilityValue: 9,
            craftTime: 240,
            craftSkillCode: "wpnc",
            craftSecondarySkillCodes: ["mtlc", "mnrl"],
            ...fields,
        },
        { actor, id: "repairgear" },
    );
    logic.initialize();
    const resolve = vi
        .spyOn(Helpers, "fvttLogicFromUuidSync")
        .mockImplementation((uuid) => (uuid === logic.uuid ? logic : undefined));
    const test = vi
        .spyOn(skill.masteryLevel, "successValueTest")
        .mockResolvedValue({ targetValue: 1 } as any);
    const prompt = vi.spyOn(Helpers, "dialog").mockResolvedValue({ action: "accept" } as any);
    (logic.item.update as any).mockImplementation(async (payload: any) => {
        logic.data.durabilityValue = payload["system.durabilityValue"];
    });
    return { logic, skill, actor, resolve, test, prompt };
}
const context = (scope: Record<string, unknown> = {}) =>
    new SohlActionContext({ speaker: new SohlSpeaker(), scope });
const repair = (f: ReturnType<typeof fixture>, scope = {}) =>
    (f.logic as any).fieldRepair(context(scope));
afterEach(() => vi.restoreAllMocks());
describe("owner-directed field repair", () => {
    it("registers a set-down gear action and uses the real SkillLogic SV seam", async () => {
        const f = fixture();
        const action = MiscGearLogic.defineIntrinsicActions().find(
            (a) => a.shortcode === "fieldRepair",
        );
        expect(action).toMatchObject({ executor: "fieldRepair", scope: "self" });
        expect(action?.trigger).not.toContain("isCarried");
        expect((f.logic as any).canFieldRepair).toBe(true);
        await repair(f, { situationalModifier: 999, diamondAllocation: {} });
        expect(f.test).toHaveBeenCalledOnce();
        expect(f.test.mock.calls[0][0].scope).toEqual({});
        expect(f.prompt).toHaveBeenCalledTimes(2);
        expect(f.prompt.mock.calls[0][0]).toMatchObject({ data: { hours: 24 } });
        expect(f.logic.item.update).toHaveBeenCalledExactlyOnceWith({
            "system.durabilityValue": 10,
        });
        expect(f.logic.quality.effective).toBe(0);
        expect(f.logic.maxDurability.effective).toBe(10);
        await repair(f);
        expect(f.test).toHaveBeenCalledOnce();
    });
    it("records the accepted current value when repair reaches the maximum", async () => {
        const f = fixture();
        await repair(f);
        expect(f.logic.currentDurability).toBe(10);
        expect(f.logic.durabilityWear).toBe(0);
        f.logic.durability.add("Maximum effect", "Effect", 2);
        expect(f.logic.currentDurability).toBe(10);
        expect(f.logic.durabilityWear).toBe(2);
        expect(f.logic.item.update).toHaveBeenCalledTimes(1);
    });
    it("dispatches the intrinsic executor and still requires both confirmations", async () => {
        const f = fixture();
        await dispatchChatCardAction(f.logic, {
            dataset: {
                action: "fieldRepair",
                skipDialog: "true",
                scope: JSON.stringify({ itemUuid: f.logic.uuid, targetValue: 99 }),
            },
            textContent: "Field Repair",
        } as any);
        expect(f.test).toHaveBeenCalledOnce();
        expect(f.prompt).toHaveBeenCalledTimes(2);
        expect(f.logic.item.update).toHaveBeenCalledOnce();
    });
    it("rejects a missing actor and ownership without a dialog", async () => {
        const f = fixture();
        (f.logic.item as any).isOwner = false;
        await repair(f);
        expect((f.logic as any).canFieldRepair).toBe(false);
        expect(f.prompt).not.toHaveBeenCalled();
        (f.logic.item as any).isOwner = true;
        vi.spyOn(f.logic, "actorLogic", "get").mockReturnValue(null);
        await repair(f);
        expect((f.logic as any).canFieldRepair).toBe(false);
        expect(f.prompt).not.toHaveBeenCalled();
    });
    it("deriving availability performs no test or persistence", () => {
        const f = fixture();
        for (let i = 0; i < 3; i++) expect((f.logic as any).canFieldRepair).toBe(true);
        expect(f.prompt).not.toHaveBeenCalled();
        expect(f.test).not.toHaveBeenCalled();
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it.each([0, 0.25])("preserves crafting time %s", async (craftTime) => {
        const f = fixture({ craftTime });
        await repair(f);
        expect(f.prompt.mock.calls[0][0]).toMatchObject({ data: { hours: craftTime * 0.1 } });
    });
    it.each([
        { durabilityBase: 0 },
        { durabilityValue: 0 },
        { durabilityValue: null },
        { durabilityValue: 8 },
        { craftTime: null },
        { craftTime: -1 },
        { craftTime: Infinity },
        { craftSkillCode: "missing" },
    ])("refuses ineligible fields %j", async (fields) => {
        const f = fixture(fields);
        expect((f.logic as any).canFieldRepair).toBe(false);
        await repair(f);
        expect(f.prompt).not.toHaveBeenCalled();
        expect(f.test).not.toHaveBeenCalled();
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it("canceling expense performs no test or update", async () => {
        const f = fixture();
        f.prompt.mockResolvedValue(null);
        await repair(f);
        expect(f.test).not.toHaveBeenCalled();
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it.each([undefined, false, { targetValue: 0 }, { targetValue: NaN }])(
        "does not restore for SV result %j",
        async (result) => {
            const f = fixture();
            f.test.mockResolvedValue(result as any);
            await repair(f);
            expect(f.prompt).toHaveBeenCalledOnce();
            expect(f.logic.item.update).not.toHaveBeenCalled();
        },
    );
    it("canceling restoration leaves the pool unchanged", async () => {
        const f = fixture();
        f.prompt.mockResolvedValueOnce({ action: "accept" } as any).mockResolvedValueOnce(null);
        await repair(f);
        expect(f.test).toHaveBeenCalledOnce();
        expect(f.logic.item.update).not.toHaveBeenCalled();
    });
    it.each(["owner", "deleted", "replaced", "damage", "time", "skill"])(
        "rechecks %s after expense",
        async (change) => {
            const f = fixture();
            f.prompt.mockImplementation(async () => {
                if (change === "owner") (f.logic.item as any).isOwner = false;
                if (change === "deleted") f.resolve.mockReturnValue(undefined);
                if (change === "replaced") f.resolve.mockReturnValue(Object.create(f.logic));
                if (change === "damage") f.logic.data.durabilityValue = 8;
                if (change === "time") f.logic.data.craftTime = 1;
                if (change === "skill") f.logic.data.craftSkillCode = "missing";
                return { action: "accept" } as any;
            });
            await repair(f);
            expect(f.test).not.toHaveBeenCalled();
            expect(f.logic.item.update).not.toHaveBeenCalled();
        },
    );
    it.each(["owner", "deleted", "full", "damage", "maximum", "skill"])(
        "rechecks %s before restoring",
        async (change) => {
            const f = fixture();
            f.prompt.mockImplementation(async () => {
                if (f.test.mock.calls.length) {
                    if (change === "owner") (f.logic.item as any).isOwner = false;
                    if (change === "deleted") f.resolve.mockReturnValue(undefined);
                    if (change === "full") f.logic.data.durabilityValue = 10;
                    if (change === "damage") f.logic.data.durabilityValue = 8;
                    if (change === "maximum") f.logic.durability.add("Effect", "Effect", 2);
                    if (change === "skill") f.actor.items.delete("producer");
                }
                return { action: "accept" } as any;
            });
            await repair(f);
            expect(f.test).toHaveBeenCalledOnce();
            expect(f.logic.item.update).not.toHaveBeenCalled();
        },
    );
    it("refuses stale identity before prompting", async () => {
        const f = fixture();
        await repair(f, { itemUuid: "Item.other" });
        expect(f.prompt).not.toHaveBeenCalled();
    });
});
