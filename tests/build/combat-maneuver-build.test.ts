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
import { positionOfFrontmatterPath } from "@heroiclands/package-build/engine/diagnostics";
import { readField } from "@heroiclands/package-build/engine/field-spec";
import { ITEM_BUILDERS as stockBuilders } from "@heroiclands/package-build/sohl/item-builders";
import { ITEM_BUILDERS } from "../../utils/item-builders.mjs";

const builders = ITEM_BUILDERS as typeof stockBuilders;
const field = builders.skill.fields.find(
    (entry: any) => entry.to === "combatManeuvers",
)! as Parameters<typeof readField>[0];
const read = (fm: object) => readField(field, fm);

function failure(fm: object): Error & { keyPath?: (string | number)[] } {
    try {
        read(fm);
    } catch (error) {
        return error as Error & { keyPath?: (string | number)[] };
    }
    throw new Error("Expected an invalid combat-maneuver block to be refused");
}

const SWEEP = { shortcode: "sweep", name: "Sweep", weaponCategory: ["trip"], aspects: [null] };
const POINT = {
    shortcode: "pointstrike",
    name: "Point Strike",
    weaponCategory: ["punch", "kick"],
    aspects: ["blunt"],
};

describe("a skill's combat maneuvers in the content build", () => {
    it("declares the field after every stock skill field, leaving those untouched", () => {
        const stock = stockBuilders.skill.fields as readonly object[];
        expect(builders.skill.fields.slice(0, stock.length)).toEqual([...stock]);
        expect(builders.skill.fields.at(-1)).toBe(field);
        expect(builders.skill.img).toBe(stockBuilders.skill.img);
    });

    it("emits the authored list from the system block", () => {
        const fm = { subType: "combat", sohl: { system: { combatManeuvers: [SWEEP, POINT] } } };
        expect(read(fm)).toEqual([SWEEP, POINT]);
        expect(builders.skill.system(fm)).toMatchObject({ combatManeuvers: [SWEEP, POINT] });
    });

    it("emits a fresh empty list for a skill that teaches none", () => {
        const first = builders.skill.system({ subType: "combat" }) as {
            combatManeuvers: unknown[];
        };
        const second = builders.skill.system({ subType: "combat" }) as {
            combatManeuvers: unknown[];
        };
        expect(first.combatManeuvers).toEqual([]);
        expect(first.combatManeuvers).not.toBe(second.combatManeuvers);
    });

    it("leaves a combat technique's strike mode where the stock builder puts it", () => {
        const strikeMode = { type: "melee", name: "Kick", weaponCategory: "kick" };
        const out = builders.skill.system({
            subType: "combattechnique",
            sohl: { system: { strikeMode } },
        }) as Record<string, unknown>;
        expect(out.strikeMode).toEqual(strikeMode);
        expect(out.combatManeuvers).toEqual([]);
    });

    it("refuses an invalid block through the compiled system builder", () => {
        expect(() =>
            builders.skill.system({
                subType: "combat",
                sohl: { system: { combatManeuvers: [{ ...SWEEP, weaponCategory: ["unarmed"] }] } },
            }),
        ).toThrow(/unarmed/);
    });

    it("locates a finding at the offending key under the system block", () => {
        const error = failure({
            sohl: { system: { combatManeuvers: [SWEEP, { ...POINT, aspects: ["slashing"] }] } },
        });
        expect(error.message).toMatch(/^Invalid skill combatManeuvers\[1\]\.aspects\[0\]/);
        expect(error.keyPath).toEqual(["sohl", "system", "combatManeuvers", 1, "aspects", 0]);
    });

    it("locates a finding at the offending key in the block", () => {
        const error = failure({ sohl: { combatManeuvers: [{ ...SWEEP, extra: true }] } });
        expect(error.keyPath).toEqual(["sohl", "combatManeuvers", 0, "extra"]);
    });

    it("locates a repeated shortcode at the second maneuver", () => {
        const error = failure({
            sohl: { system: { combatManeuvers: [SWEEP, { ...POINT, shortcode: "sweep" }] } },
        });
        expect(error.keyPath).toEqual(["sohl", "system", "combatManeuvers", 1, "shortcode"]);
    });

    it("places the finding on the authored source line", () => {
        const note = [
            "---",
            "name: Test",
            "sohl:",
            "  system:",
            "    combatManeuvers:",
            "      - shortcode: sweep",
            "        name: Sweep",
            "        weaponCategory: [trip, unarmed]",
            "---",
            "",
        ].join("\n");
        const error = failure({
            sohl: {
                system: {
                    combatManeuvers: [
                        { shortcode: "sweep", name: "Sweep", weaponCategory: ["trip", "unarmed"] },
                    ],
                },
            },
        });
        expect(positionOfFrontmatterPath(note, error.keyPath!)).toMatchObject({ line: 8 });
    });
});
