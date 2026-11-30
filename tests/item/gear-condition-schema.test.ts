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
import { readFileSync } from "node:fs";
import path from "node:path";

// Isolate the owning schema declaration from the unrelated Foundry document tree.
vi.mock("@src/document/item/foundry/SohlItemDataModel", () => ({
    SohlItemDataModel: class {
        static defineSchema() {
            return {};
        }
    },
}));
import { GearDataModel } from "@src/document/item/foundry/GearDataModel";

const fields = GearDataModel.defineSchema() as unknown as Record<
    string,
    { options: Record<string, unknown> }
>;

const published = JSON.parse(
    readFileSync(path.join(import.meta.dirname, "../../build/schema.json"), "utf8"),
);

describe("the actual shared gear field declarations", () => {
    it("allows signed integer Quality with the ordinary zero default", () => {
        expect(fields.qualityBase.options.integer).toBe(true);
        expect(fields.qualityBase.options.initial).toBe(0);
        expect(fields.qualityBase.options.min).toBeUndefined();
    });

    it("distinguishes full/null from destroyed/zero in the persisted current pool", () => {
        expect(fields.durabilityValue).toBeDefined();
        expect(fields.durabilityValue.options).toMatchObject({
            integer: true,
            nullable: true,
            min: 0,
            initial: null,
        });
    });

    it("keeps the established durability base field and its untracked zero default", () => {
        expect(fields.durabilityBase.options).toMatchObject({ integer: true, min: 0, initial: 0 });
    });
});

describe("the published gear authoring schema", () => {
    it.each([
        "armorgear",
        "containergear",
        "miscgear",
        "projectilegear",
        "weapongear",
        "concoctiongear",
    ])("publishes the condition and crafting fields for %s", (subtype) => {
        const entry = published.documents?.Item?.[subtype];
        expect(entry, `Item.${subtype} is published`).toBeDefined();
        expect([...entry.own, ...entry.inherited]).toEqual(
            expect.arrayContaining([
                "durabilityValue",
                "craftCost",
                "craftTime",
                "craftSkillCode",
                "craftSecondarySkillCodes",
            ]),
        );
    });
});
