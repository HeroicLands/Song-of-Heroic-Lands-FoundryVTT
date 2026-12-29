/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { describe, expect, it, vi } from "vitest";
vi.mock("@src/document/item/foundry/SohlItemDataModel", () => ({
    SohlItemDataModel: class {
        static defineSchema() {
            return {};
        }
    },
}));
import { GearDataModel } from "@src/document/item/foundry/GearDataModel";
const fields = GearDataModel.defineSchema() as any;
describe("shared gear crafting schema", () => {
    it.each(["craftCost", "craftTime"])("keeps %s fractional, nullable and nonnegative", (key) => {
        expect(fields[key]?.options).toMatchObject({ initial: null, nullable: true, min: 0 });
        expect(fields[key].options.integer).not.toBe(true);
    });
    it("uses an empty producer sentinel and rejects a supplied blank code", () => {
        expect(fields.craftSkillCode?.options).toMatchObject({
            initial: "",
            nullable: false,
            trim: false,
        });
        const validate = fields.craftSkillCode.options.validate;
        expect(validate("")).toBe(true);
        expect(validate("wpnc")).toBe(true);
        expect(validate("   ")).toBe(false);
    });
    it("keeps secondaries ordered with an empty default and nonblank elements", () => {
        expect(fields.craftSecondarySkillCodes?.options.initial).toEqual([]);
        const options = fields.craftSecondarySkillCodes.element.options;
        expect(options).toMatchObject({ nullable: false, blank: false, trim: false });
        expect(options.validate("mtlc")).toBe(true);
        expect(options.validate("  ")).toBe(false);
    });
});
