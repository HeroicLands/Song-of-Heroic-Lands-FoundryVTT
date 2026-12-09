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

import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import Handlebars from "handlebars";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
    buildCombatManeuverSelects,
    readCombatManeuverChoice,
    showAttackDialog,
    showDefenseDialog,
    wireCombatManeuverSelects,
} from "@src/document/combatant/logic/combatant-dialogs";
import * as FoundryHelpersMock from "@src/core/FoundryHelpers";
import { registerTestHbsHelpers, renderTemplateReal } from "@tests/mocks/hbs-helpers";
import type { CombatManeuverData } from "@src/entity/strikemode/combatManeuver";
import type { OfferedCombatManeuver } from "@src/entity/strikemode/combatManeuverOffer";

const LANG: Record<string, string> = JSON.parse(
    readFileSync(resolve(process.cwd(), "lang/en.json"), "utf8"),
);

// Format option labels from the real strings, so the tests read what a player sees.
beforeEach(() => {
    vi.spyOn(sohl.i18n as any, "format").mockImplementation(((
        key: string,
        data: Record<string, unknown> = {},
    ) =>
        Object.entries(data).reduce(
            (str, [k, v]) => str.replaceAll(`{${k}}`, String(v)),
            LANG[key] ?? key,
        )) as any);
});
afterEach(() => vi.restoreAllMocks());

const ATTACK_DIALOG = "systems/sohl/templates/dialog/attack-dialog.hbs";

/** A maneuver that changes nothing, named as given. */
function maneuver(shortcode: string, name: string): CombatManeuverData {
    const off = { disabled: false, modifier: 0, successLevelMod: 0 };
    return {
        shortcode,
        name,
        weaponCategory: ["sword"],
        aspects: [],
        traits: {},
        addlTAs: { impact: 0, action: 0, setup: 0, precision: 0 },
        impact: { modifier: 0 },
        spread: { modifier: 0 },
        attack: off,
        defense: { block: off, counterstrike: off },
    };
}

function offered(
    m: CombatManeuverData,
    testKind: OfferedCombatManeuver["testKind"] = "attack",
): OfferedCombatManeuver {
    return { maneuver: m, testKind, skillCode: "pathofbreath", skillName: "Path of Breath" };
}

const PRECISION = offered(maneuver("precisionstrike", "Precision Strike"));
const TEMPO = offered(maneuver("tempoform", "Tempo Form"));

function strikeMode(itemUuid: string, smId: string, name: string): any {
    return { name, shortcode: smId, pointerData: { itemUuid, smId } };
}
const SWING = strikeMode("Item.sword", "swing", "Arming Sword Swing");
const THRUST = strikeMode("Item.sword", "thrust", "Arming Sword Thrust");

/** Capture the dialog spec and answer it with `form`. */
function answerWith(form: Record<string, unknown>) {
    const captured: { spec?: any } = {};
    vi.spyOn(FoundryHelpersMock, "dialog").mockImplementation(async (s: any) => {
        captured.spec = s;
        return s.callback(form, "ok");
    });
    return captured;
}

describe("buildCombatManeuverSelects", () => {
    it("builds a select only for a mode offered a maneuver, visible only for the selected mode", () => {
        const selects = buildCombatManeuverSelects(
            { "0": [], "1": [PRECISION, TEMPO], "2": [TEMPO] },
            "1",
        );
        expect(selects).toEqual([
            {
                modeKey: "1",
                name: "maneuver-1",
                choices: {
                    "0": "Precision Strike (Path of Breath)",
                    "1": "Tempo Form (Path of Breath)",
                },
                hidden: false,
            },
            {
                modeKey: "2",
                name: "maneuver-2",
                choices: { "0": "Tempo Form (Path of Breath)" },
                hidden: true,
            },
        ]);
    });

    it("builds nothing when no mode is offered a maneuver", () => {
        expect(buildCombatManeuverSelects({ "0": [], "1": [] }, "0")).toEqual([]);
    });
});

describe("readCombatManeuverChoice", () => {
    it("reads no maneuver for the none option, a missing field or an index outside the offer", () => {
        expect(readCombatManeuverChoice({ "maneuver-0": "" }, "0", [PRECISION])).toBeUndefined();
        expect(readCombatManeuverChoice({}, "0", [PRECISION])).toBeUndefined();
        expect(readCombatManeuverChoice({ "maneuver-0": "4" }, "0", [PRECISION])).toBeUndefined();
        expect(readCombatManeuverChoice({ "maneuver-0": "0" }, "0", undefined)).toBeUndefined();
    });

    it("reads the chosen maneuver of the given mode only", () => {
        const form = { "maneuver-0": "1", "maneuver-1": "0" };
        expect(readCombatManeuverChoice(form, "0", [PRECISION, TEMPO])).toBe(TEMPO);
        expect(readCombatManeuverChoice(form, "1", [PRECISION])).toBe(PRECISION);
    });
});

/** The source of the `<select>` named `name`, up to its closing tag. */
function maneuverSelectSource(html: string, name: string): string {
    const start = html.indexOf(`name="${name}"`);
    expect(start).toBeGreaterThanOrEqual(0);
    const end = html.indexOf("</select>", start);
    expect(end).toBeGreaterThan(start);
    return html.slice(start, end);
}

describe("attack-dialog.hbs combat maneuver selects", () => {
    const base = {
        aimChoices: { th: "Thorax" },
        defaultAim: "th",
        modeChoices: { "0": "Arming Sword Swing", "1": "Arming Sword Thrust" },
        defaultModeIdx: "0",
        situationalModifier: 0,
    };

    it("renders no maneuver select when no mode is offered one", () => {
        const html = renderTemplateReal(ATTACK_DIALOG, { ...base, maneuverSelects: [] });
        expect(html).not.toContain("data-maneuver-mode");
    });

    it("opens each select on the no-maneuver option, with no maneuver selected", () => {
        const html = renderTemplateReal(ATTACK_DIALOG, {
            ...base,
            maneuverSelects: buildCombatManeuverSelects({ "0": [PRECISION], "1": [TEMPO] }, "0"),
        });
        expect(html).toContain('name="maneuver-0"');
        expect(html).toContain('name="maneuver-1"');
        expect(html).toContain('<option value="" selected>No maneuver</option>');
        expect(html).toContain('<option value="0">Precision Strike (Path of Breath)</option>');
        // Each maneuver select opens on the none option; the strike-mode select is not checked.
        for (const name of ["maneuver-0", "maneuver-1"]) {
            const select = maneuverSelectSource(html, name);
            expect(select).toContain('<option value="" selected>');
            expect(select.match(/\sselected[\s>]/g)).toHaveLength(1);
        }
        // Only the selected mode's select is shown.
        expect(html).toMatch(/data-maneuver-mode="1"\s+hidden/);
        expect(html).not.toMatch(/data-maneuver-mode="0"\s+hidden/);
    });
});

describe("showAttackDialog with combat maneuvers", () => {
    it("offers a select only for the modes that match a maneuver, and wires it", async () => {
        const captured = answerWith({ modeIdx: "0" });
        await showAttackDialog("Attack", { th: "Thorax" }, "th", [SWING, THRUST], 0, [
            [],
            [PRECISION],
        ]);
        expect(captured.spec.data.maneuverSelects.map((m: any) => m.modeKey)).toEqual(["1"]);
        expect(captured.spec.render).toBeTypeOf("function");
    });

    it("offers no select and no render hook when nothing matches", async () => {
        const captured = answerWith({ modeIdx: "0" });
        await showAttackDialog("Attack", { th: "Thorax" }, "th", [SWING, THRUST], 0);
        expect(captured.spec.data.maneuverSelects).toEqual([]);
        expect(captured.spec.render).toBeUndefined();
    });

    it("chooses no maneuver unless the player picks one", async () => {
        answerWith({ modeIdx: "1", aim: "th", "maneuver-1": "" });
        const result = await showAttackDialog(
            "Attack",
            { th: "Thorax" },
            "th",
            [SWING, THRUST],
            1,
            [[], [PRECISION]],
        );
        expect(result?.maneuver).toBeUndefined();
        expect(result).not.toHaveProperty("maneuver");
    });

    it("returns the maneuver the player picked for the selected mode", async () => {
        answerWith({ modeIdx: "1", aim: "th", "maneuver-1": "1" });
        const result = await showAttackDialog(
            "Attack",
            { th: "Thorax" },
            "th",
            [SWING, THRUST],
            0,
            [[TEMPO], [PRECISION, TEMPO]],
        );
        expect(result?.mode).toEqual(THRUST.pointerData);
        expect(result?.maneuver).toBe(TEMPO);
    });

    it("ignores a pick left on a mode the player moved away from", async () => {
        answerWith({ modeIdx: "1", aim: "th", "maneuver-0": "0" });
        const result = await showAttackDialog(
            "Attack",
            { th: "Thorax" },
            "th",
            [SWING, THRUST],
            0,
            [[TEMPO], [PRECISION]],
        );
        expect(result?.maneuver).toBeUndefined();
    });
});

describe("showDefenseDialog with combat maneuvers", () => {
    const BLOCK = offered(maneuver("flowingguard", "Flowing Guard"), "block");

    /** Render the dialog's inline source the way the dialog boundary does. */
    function render(spec: any): string {
        registerTestHbsHelpers();
        return Handlebars.compile(spec.content)(spec.data);
    }

    it("renders the choices and labels as data and opens on no maneuver", async () => {
        const captured = answerWith({ choice: "0" });
        await showDefenseDialog("Block", "Block with:", { "0": "Shield <Bash>", "1": "Cut" }, "0", {
            "0": [BLOCK],
            "1": [],
        });
        const html = render(captured.spec);
        expect(captured.spec.content).not.toContain("Shield");
        expect(captured.spec.content).not.toContain("Flowing Guard");
        expect(html).toContain("Shield &lt;Bash&gt;");
        expect(html).toContain('name="maneuver-0"');
        expect(html).not.toContain('name="maneuver-1"');
        expect(html).toContain('<option value="" selected>No maneuver</option>');
        expect(html).toContain("Flowing Guard (Path of Breath)");
        expect(html).toContain("Additional Modifier:");
        expect(captured.spec.render).toBeTypeOf("function");
    });

    it("chooses no maneuver by default and returns the one the player picks", async () => {
        answerWith({ choice: "0", situationalModifier: "5" });
        await expect(
            showDefenseDialog("Block", "Block with:", { "0": "Shield" }, "0", { "0": [BLOCK] }),
        ).resolves.toEqual({ key: "0", situationalModifier: 5 });

        answerWith({ choice: "0", situationalModifier: "0", "maneuver-0": "0" });
        await expect(
            showDefenseDialog("Block", "Block with:", { "0": "Shield" }, "0", { "0": [BLOCK] }),
        ).resolves.toEqual({ key: "0", situationalModifier: 0, maneuver: BLOCK });
    });

    it("offers no select when no choice matches a maneuver", async () => {
        const captured = answerWith({ choice: "0" });
        await showDefenseDialog("Respond", "Respond with:", { "0": "Dodge" }, "0");
        expect(captured.spec.data.maneuverSelects).toEqual([]);
        expect(captured.spec.render).toBeUndefined();
        expect(render(captured.spec)).not.toContain("data-maneuver-mode");
    });
});

describe("wireCombatManeuverSelects", () => {
    it("shows only the selected mode's select and follows a change of mode", () => {
        let onChange: () => void = () => {};
        const modeSelect = {
            value: "0",
            addEventListener: (_type: string, fn: () => void) => {
                onChange = fn;
            },
        };
        const groups = [
            { dataset: { maneuverMode: "0" }, hidden: true },
            { dataset: { maneuverMode: "1" }, hidden: false },
        ];
        const form = {
            querySelector: () => modeSelect,
            querySelectorAll: () => groups,
        };
        const element = { querySelector: () => form } as unknown as HTMLElement;
        wireCombatManeuverSelects(element, "modeIdx");
        expect(groups.map((g) => g.hidden)).toEqual([false, true]);
        modeSelect.value = "1";
        onChange();
        expect(groups.map((g) => g.hidden)).toEqual([true, false]);
    });
});
