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
