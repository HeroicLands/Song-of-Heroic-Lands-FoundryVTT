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
import { SohlActionContext } from "@src/entity/action/SohlActionContext";
import { SohlSpeaker } from "@src/core/logic/SohlSpeaker";
import * as Helpers from "@src/core/FoundryHelpers";
import { makeItemLogic } from "@tests/mocks/logicHarness";
function fixture(fields: Record<string, unknown> = {}) {
    const logic = makeItemLogic(MiscGearLogic, "miscgear", {
        quantity: 1,
        isCarried: false,
        weightBase: 1,
        valueBase: 10,
        qualityBase: 0,
        durabilityBase: 10,
        durabilityValue: 5,
        ...fields,
    });
    logic.initialize();
    vi.spyOn(Helpers, "fvttLogicFromUuidSync").mockImplementation((uuid) =>
        uuid === logic.uuid ? logic : undefined,
    );
    return logic;
}
function context(scope: Record<string, unknown> = {}, skipDialog = true): any {
    return new SohlActionContext({
        speaker: new SohlSpeaker({ alias: "Owner" }),
        scope,
        skipDialog,
    });
}
const apply = (logic: MiscGearLogic, scope: Record<string, unknown>) =>
    (logic as any).applyDamage(context(scope));
afterEach(() => vi.restoreAllMocks());
describe("owner-accepted gear damage", () => {
    it.each([
        [0, undefined],
        [5, undefined],
        [6, 4],
        [10, 4],
        [11, 0],
    ])("impact %s writes only current %s", async (impact, expected) => {
        const logic = fixture();
        await apply(logic, { impact, itemUuid: logic.uuid });
        if (expected === undefined) expect(logic.item.update).not.toHaveBeenCalled();
        else
            expect(logic.item.update).toHaveBeenCalledExactlyOnceWith({
                "system.durabilityValue": expected,
            });
        expect(logic.quality.effective).toBe(0);
        expect(logic.maxDurability.effective).toBe(10);
    });
    it("reads the live pool for every acceptance of the same offer", async () => {
        const logic = fixture();
        const scope = { impact: 10, itemUuid: logic.uuid };
        (logic.item.update as any).mockImplementation(async (payload: any) => {
            logic.data.durabilityValue = payload["system.durabilityValue"];
        });
        await apply(logic, scope);
        expect(logic.data.durabilityValue).toBe(4);
        await apply(logic, scope);
        expect(logic.data.durabilityValue).toBe(0);
        await apply(logic, scope);
        expect(logic.item.update).toHaveBeenCalledTimes(2);
    });
    it("dispatches the normal intrinsic action from a live repeatable card", async () => {
        const logic = fixture();
        (logic.item.update as any).mockImplementation(async (payload: any) => {
            logic.data.durabilityValue = payload["system.durabilityValue"];
        });
        const button = {
            dataset: {
                action: "applyDamage",
                skipDialog: "true",
                scope: JSON.stringify({ impact: 10, itemUuid: logic.uuid }),
            },
            textContent: "Apply Gear Damage",
        } as any;
        await dispatchChatCardAction(logic, button);
        await dispatchChatCardAction(logic, button);
        expect(logic.item.update).toHaveBeenNthCalledWith(1, { "system.durabilityValue": 4 });
        expect(logic.item.update).toHaveBeenNthCalledWith(2, { "system.durabilityValue": 0 });
        expect(logic.item.update).toHaveBeenCalledTimes(2);
    });
    it.each([-1, Infinity, NaN, "6", null])(
        "rejects invalid incoming impact %s",
        async (impact) => {
            const logic = fixture();
            await apply(logic, { impact, itemUuid: logic.uuid });
            expect(logic.item.update).not.toHaveBeenCalled();
        },
    );
    it.each(["nonowner", "deleted", "stale", "missing", "untracked", "destroyed", "replaced"])(
        "rejects %s acceptance",
        async (kind) => {
            const logic = fixture(
                kind === "untracked" ? { durabilityBase: 0 }
                : kind === "destroyed" ? { durabilityValue: 0 }
                : {},
            );
            if (kind === "nonowner") (logic.item as any).isOwner = false;
            if (kind === "replaced")
                vi.mocked(Helpers.fvttLogicFromUuidSync).mockReturnValue(Object.create(logic));
            if (kind === "deleted")
                vi.mocked(Helpers.fvttLogicFromUuidSync).mockReturnValue(undefined);
            const scope: Record<string, unknown> = {
                impact: 11,
                itemUuid: kind === "stale" ? "Item.other" : logic.uuid,
            };
            if (kind === "missing") delete scope.itemUuid;
            await apply(logic, scope);
            expect(logic.item.update).not.toHaveBeenCalled();
        },
    );
    it.each([
        [{ durabilityBase: 0 }, "SOHL.Gear.damageUntracked"],
        [{ durabilityValue: 0 }, "SOHL.Gear.damageDestroyed"],
    ])("explains an owner's unavailable condition %j", async (fields, reason) => {
        const logic = fixture(fields);
        const warning = vi.spyOn(sohl.log, "uiWarn");
        const prompt = vi.spyOn(Helpers, "dialog");
        expect(await apply(logic, { impact: 11, itemUuid: logic.uuid })).toBe(false);
        expect(warning).toHaveBeenCalledExactlyOnceWith(reason);
        expect(prompt).not.toHaveBeenCalled();
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it("refuses a nonowner before exposing condition or prompting", async () => {
        const logic = fixture({ durabilityBase: 0 });
        (logic.item as any).isOwner = false;
        const warning = vi.spyOn(sohl.log, "uiWarn");
        const prompt = vi.spyOn(Helpers, "dialog");
        expect(await apply(logic, { impact: 11, itemUuid: logic.uuid })).toBe(false);
        expect(warning).not.toHaveBeenCalled();
        expect(prompt).not.toHaveBeenCalled();
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it("uses an effect-adjusted full pool at acceptance time", async () => {
        const logic = fixture({ durabilityValue: null });
        const scope = { impact: 11, itemUuid: logic.uuid };
        logic.durability.add("Maximum effect", "Effect", 5);
        await apply(logic, scope);
        expect(logic.item.update).not.toHaveBeenCalled();
        logic.durability.delete("Effect");
        await apply(logic, scope);
        expect(logic.item.update).toHaveBeenCalledExactlyOnceWith({ "system.durabilityValue": 9 });
    });
    it("a menu invocation prompts, and cancellation makes no update", async () => {
        const logic = fixture();
        const prompt = vi.spyOn(Helpers, "dialog").mockResolvedValue(null);
        await (logic as any).applyDamage(context({}, false));
        expect(prompt).toHaveBeenCalledOnce();
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it("takes a numeric menu answer and rechecks condition after the dialog", async () => {
        const logic = fixture();
        vi.spyOn(Helpers, "dialog").mockImplementation(async () => {
            logic.data.durabilityValue = 3;
            return { action: "apply", data: { impact: "7" } };
        });
        await (logic as any).applyDamage(context({}, false));
        expect(logic.item.update).toHaveBeenCalledExactlyOnceWith({ "system.durabilityValue": 0 });
    });
    it.each(["ownership", "deletion"])("rechecks %s after a menu dialog", async (change) => {
        const logic = fixture();
        vi.spyOn(Helpers, "dialog").mockImplementation(async () => {
            if (change === "ownership") (logic.item as any).isOwner = false;
            else vi.mocked(Helpers.fvttLogicFromUuidSync).mockReturnValue(undefined);
            return { action: "apply", data: { impact: 11 } };
        });
        await (logic as any).applyDamage(context({}, false));
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it("offers a normal intrinsic damage action even for uncarried tracked gear", () => {
        const action = MiscGearLogic.defineIntrinsicActions().find(
            (entry) => entry.shortcode === "applyDamage",
        );
        expect(action).toMatchObject({ executor: "applyDamage", scope: "self" });
        expect(action?.trigger).not.toContain("isCarried");
    });
});
