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

import { describe, expect, it } from "vitest";
import { MiscGearLogic } from "@src/document/item/logic/MiscGearLogic";
import { gearCondition } from "@src/document/item/logic/gear-condition";
import { ValueModifier } from "@src/entity/modifier/ValueModifier";
import { defaultFromJSON } from "@src/utils/helpers";
import { ITEM_KIND } from "@src/utils/constants";
import { makeItemLogic } from "@tests/mocks/logicHarness";

function gear(fields: Record<string, unknown> = {}) {
    const logic = makeItemLogic(MiscGearLogic, ITEM_KIND.MISCGEAR, {
        weightBase: 1,
        valueBase: 10,
        quantity: 1,
        isCarried: true,
        qualityBase: 0,
        durabilityBase: 10,
        durabilityValue: null,
        sharedWithCohortIds: [],
        containerId: null,
        ...fields,
    });
    logic.initialize();
    return logic;
}

describe("pure condition arithmetic", () => {
    it.each([0, 500, -500])("base zero stays untracked with effective maximum %s", (maximum) => {
        expect(gearCondition(0, maximum, 0)).toEqual({
            tracked: false,
            maximum: 0,
            current: undefined,
            wear: 0,
            destroyed: false,
        });
    });
    it.each([
        [10, undefined, 10, 0, false],
        [10, 0, 0, 10, true],
        [10, 6, 6, 4, false],
        [10, 99, 10, 0, false],
        [-12, undefined, 1, 0, false],
    ])("bounds maximum %s and saved current %s", (maximum, saved, current, wear, destroyed) => {
        expect(gearCondition(10, maximum as number, saved as number | undefined)).toEqual({
            tracked: true,
            maximum: Math.max(1, maximum as number),
            current,
            wear,
            destroyed,
        });
    });
});

describe("shared gear modifier and condition accessors", () => {
    it("preserves modifier bindings and aliases the same maximum object", () => {
        const logic = gear({ qualityBase: -2 });
        expect(logic.quality).toBeInstanceOf(ValueModifier);
        expect(logic.durability).toBeInstanceOf(ValueModifier);
        expect(logic.maxDurability).toBe(logic.durability);
        expect(logic.quality.effective).toBe(-2);
        expect(logic.durability.base).toBe(10);
        expect(logic.maxDurability.effective).toBe(8);
        expect(logic.currentDurability).toBe(8);
        expect(logic.isDurabilityTracked).toBe(true);
        expect(logic.isUsable).toBe(true);
    });

    it.each([null, undefined])(
        "saved current %s means full without a persistence write",
        (durabilityValue) => {
            const logic = gear({ qualityBase: 2, durabilityValue });
            logic.evaluate();
            logic.finalize();
            expect(logic.currentDurability).toBe(12);
            expect(logic.durabilityWear).toBe(0);
            expect(logic.isDestroyed).toBe(false);
            expect(logic.data.durabilityValue).toBe(durabilityValue);
            expect(logic.item.update).not.toHaveBeenCalled();
        },
    );

    it.each([0, 500, -500])(
        "untracked gear gains no pool from Quality %s or effects",
        (qualityBase) => {
            const logic = gear({ durabilityBase: 0, qualityBase, durabilityValue: 0 });
            logic.durability.add("Effect", "Effect", 100);
            logic.durability.set("Override", "Override", 200);
            expect(logic.maxDurability.effective).toBe(0);
            expect(logic.currentDurability).toBeUndefined();
            expect(logic.durabilityWear).toBe(0);
            expect(logic.isDestroyed).toBe(false);
            expect(logic.isUsable).toBe(true);
        },
    );

    it("tracked explicit zero is destroyed while excess saved current is only clamped in memory", () => {
        const broken = gear({ durabilityValue: 0 });
        expect(broken.currentDurability).toBe(0);
        expect(broken.durabilityWear).toBe(10);
        expect(broken.isDestroyed).toBe(true);
        expect(broken.isUsable).toBe(false);
        const over = gear({ durabilityValue: 99 });
        expect(over.currentDurability).toBe(10);
        expect(over.data.durabilityValue).toBe(99);
        expect(over.item.update).not.toHaveBeenCalled();
    });

    it("reflects changing Quality and durability effects exactly once", () => {
        const logic = gear({ qualityBase: 2, durabilityValue: 7 });
        expect(logic.currentDurability).toBe(7);
        expect(logic.maxDurability.effective).toBe(12);
        logic.quality.add("Quality effect", "QEffect", 3);
        logic.durability.add("Durability effect", "DEffect", -4);
        expect(logic.maxDurability.effective).toBe(11);
        expect(logic.durabilityWear).toBe(4);
        for (let i = 0; i < 3; i++) {
            logic.evaluate();
            logic.finalize();
            expect(logic.maxDurability.effective).toBe(11);
        }
        logic.quality.delete("QEffect");
        expect(logic.maxDurability.effective).toBe(8);
        expect(logic.durabilityWear).toBe(1);
    });

    it.each(["negative-quality", "add", "ceiling", "override", "disabled"])(
        "keeps the exposed tracked maximum at least one after %s",
        (effect) => {
            const logic = gear({ qualityBase: effect === "negative-quality" ? -500 : 0 });
            if (effect === "add") logic.durability.add("Effect", "Effect", -500);
            if (effect === "ceiling") logic.durability.ceiling("Effect", "Effect", 0);
            if (effect === "override") logic.durability.set("Effect", "Effect", 0);
            if (effect === "disabled") logic.durability.setDisabled("SOHL.Test.disabled");
            expect(logic.durability.effective).toBe(1);
            expect(logic.maxDurability.effective).toBe(1);
            expect(logic.currentDurability).toBe(1);
            expect(logic.isDestroyed).toBe(false);
        },
    );

    it("retains the condition constraint and owner when cloned or JSON-revived", () => {
        const logic = gear({ qualityBase: -500 });
        const clone = logic.durability.clone(logic);
        const revived = defaultFromJSON(logic.durability.toJSON(), {
            parent: logic,
        }) as ValueModifier;
        for (const modifier of [clone, revived]) {
            expect(modifier).toBeInstanceOf(ValueModifier);
            expect(modifier).not.toBe(logic.durability);
            expect(modifier.parent).toBe(logic);
            expect(modifier.effective).toBe(1);
            modifier.set("Effect", "Effect", 0);
            expect(modifier.effective).toBe(1);
        }
    });
});
