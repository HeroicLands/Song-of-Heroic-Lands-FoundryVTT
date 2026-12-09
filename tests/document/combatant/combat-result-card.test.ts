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

import { describe, it, expect, vi, afterEach } from "vitest";
import * as CombatCards from "@src/document/combatant/logic/SohlCombatantLogic";
import { buildActionCard, postActionCard } from "@src/document/chat/action-card";
import * as Helpers from "@src/core/FoundryHelpers";
import { gateActionCardButtons } from "@src/document/chat/chat-card-gating";
import { buildCombatCardData } from "@src/document/combatant/logic/SohlCombatantLogic";
import { renderTemplateReal } from "@tests/mocks/hbs-helpers";
import Handlebars from "handlebars";
import { toFilePath, toHTMLString } from "@src/utils/helpers";
import { SohlSpeaker } from "@src/core/logic/SohlSpeaker";
vi.mock("@src/document/combat/foundry/SohlCombat", () => ({ SohlCombat: class {} }));
import * as RealHelpers from "../../../src/core/FoundryHelpers";
import { TEST_TYPE } from "@src/utils/constants";

const CARD = "systems/sohl/templates/chat/attack-result-card.hbs";

/** A stub side of the exchange (attacker or defender). */
function side(opts: {
    name: string;
    weapon?: string;
    deltas?: { name: string; numValue: number }[];
    successLevel?: number;
    testType?: string;
}): any {
    return {
        label: `${opts.name}'s test`,
        combatant: { name: opts.name, actorLogic: { id: "act1" } },
        mode: opts.weapon ? { parent: { name: opts.weapon } } : undefined,
        masteryLevelModifier: {
            constrainedEffective: 60,
            deltas: opts.deltas ?? [],
        },
        roll: { total: 42 },
        successLevel: opts.successLevel ?? 1,
        normSuccessLevel: opts.successLevel ?? 1,
        isSuccess: (opts.successLevel ?? 1) >= 1,
        isCritical: false,
        testType: opts.testType ?? TEST_TYPE.BLOCK.id,
        mishaps: new Set<string>(),
        impact: { label: "5 + d6" },
        token: null,
    };
}

/** A stub CombatResult sufficient for buildCombatCardData (no injury buttons). */
function combatResult(overrides: Record<string, any> = {}): any {
    const attackResult = side({
        name: "Aldric",
        weapon: "Broadsword",
        deltas: [{ name: "Situational", numValue: 2 }],
        successLevel: 2, // Critical Success
    });
    const defendResult = side({
        name: "Bandit",
        weapon: "Shield",
        deltas: [{ name: "Off-hand", numValue: -5 }],
        successLevel: -1, // Critical Failure → margin 3
        testType: TEST_TYPE.BLOCK.id,
    });
    return {
        attackResult,
        defendResult,
        margin: 3, // CS(2) − CF(−1) = 3 victory degrees
        tacticalAdvantages: { side: "attacker", count: 2 },
        attackerLandsBlow: true,
        defenderLandsBlow: false,
        weaponDamageSide: "defender",
        weaponDamageItemUuid: "Actor.bandit.Item.shield",
        attackerImpact: null,
        cxImpact: null,
        ...overrides,
    };
}

describe("buildCombatCardData supplies the attack-result card variables", () => {
    it("provides the attacker and defender adjustment rows", () => {
        const { atkCardData } = buildCombatCardData(combatResult());
        expect(atkCardData.attackMods).toEqual([{ name: "Situational", value: 2 }]);
        expect(atkCardData.defendMods).toEqual([{ name: "Off-hand", value: -5 }]);
    });

    it("provides the defender's weapon name", () => {
        const { atkCardData } = buildCombatCardData(combatResult());
        expect(atkCardData.defendWeapon).toBe("Shield");
    });

    it("renders the victory degrees as that many stars", () => {
        const { atkCardData } = buildCombatCardData(combatResult());
        // Margin 3 to the attacker → three filled stars.
        expect(atkCardData.vsStars).toEqual([true, true, true]);
    });

    it("renders a defender's margin as hollow stars", () => {
        const { atkCardData } = buildCombatCardData(combatResult({ margin: -2 }));
        // The defender out-margined the attacker → the stars are theirs, hollow.
        expect(atkCardData.vsStars).toEqual([false, false]);
    });

    it("leaves the stars empty on a tie (margin 0) so the card shows None", () => {
        const { atkCardData } = buildCombatCardData(combatResult({ margin: 0 }));
        expect(atkCardData.vsStars).toEqual([]);
    });

    it("gives an ignored (uncontested) defense empty defender rows", () => {
        const cr = combatResult();
        cr.defendResult.testType = TEST_TYPE.IGNORE.id;
        const { atkCardData } = buildCombatCardData(cr);
        expect(atkCardData.defendMods).toEqual([]);
    });
});

describe("attack-result-card renders the supplied variables", () => {
    async function render(overrides: Record<string, any> = {}) {
        const { atkCardData } = buildCombatCardData(combatResult(overrides));
        return renderTemplateReal(CARD, {
            ...atkCardData,
            // Injury blocks (which use the toJSON helper) stay closed.
            hasAttackInjury: false,
            hasDefendInjury: false,
        });
    }

    it("renders an explicit zero Impact TA value beside the award", async () => {
        const html = await render({
            attackResult: {
                ...side({ name: "Aldric", weapon: "Sword" }),
                mode: { impactTA: 0, parent: { name: "Sword" } },
            },
        });
        expect(html).toMatch(/Impact[^<]*<\/span>[\s\S]*?\+0/);
    });
    it("renders the attacker adjustment table with a signed value", async () => {
        const html = await render();
        expect(html).toMatch(/adj-name">Situational<\/span>[\s\S]*?adj-value"\s*>\+2</);
    });

    it("shows the Victory Stars as star icons", async () => {
        const html = await render();
        expect(html).toContain("Victory Stars:");
        expect(html).not.toContain("Value Diamonds:");
        // Three filled stars, drawn as icons rather than text glyphs.
        expect(html.match(/fa-solid fa-star/g) ?? []).toHaveLength(3);
        expect(html).not.toContain("fa-regular fa-star");
    });

    it("shows the blocked impact as an offer without an automatic break verdict", async () => {
        const html = await render({ blockedImpact: { total: 6 } });
        expect(html).toContain("Shield");
        expect(html).toContain("6");
        expect(html).not.toContain("broke!");
        expect(html).not.toContain("Weapon Quality");
        expect(html).not.toContain("3d6");
    });
    it("offers nothing when no opposing impact was observed", async () => {
        const html = await render({ blockedImpact: undefined });
        expect(html).not.toContain("must be checked for breakage");
        expect(html).not.toContain("apply gear damage");
    });
    it("omits unrelated adjustment and award labels", async () => {
        const html = await render();
        expect(html).not.toContain("Outnumbered");
        expect(html).not.toContain("may increase by");
    });
});

describe("the attack-result card with a combat maneuver", () => {
    const TEMPO = {
        testKind: "attack",
        skillCode: "pathofbreath",
        maneuver: { name: "Tempo Form" },
    };

    /** An exchange the attacker won with Tempo Form, its success level raised by one. */
    function withManeuver(): any {
        const cr = combatResult({
            margin: 1,
            tacticalAdvantages: {
                side: "attacker",
                count: 0,
                maneuver: { name: "Tempo Form", impact: 1, action: 1, setup: 0, precision: 0 },
            },
        });
        cr.attackResult.combatManeuver = TEMPO;
        cr.attackResult.masteryLevelModifier.successLevelAdjustments = [
            { name: "Tempo Form", abbrev: "TchSL", value: 1 },
        ];
        return cr;
    }

    it("labels the maneuver's success-level adjustment apart from the mastery-level deltas", () => {
        const { atkCardData } = buildCombatCardData(withManeuver());
        expect(atkCardData.attackMods).toEqual([
            { name: "Situational", value: 2 },
            { name: "SOHL.MasteryLevelModifier.successLevelAdjustment", value: 1 },
        ]);
        expect(atkCardData.defendMods).toEqual([{ name: "Off-hand", value: -5 }]);
    });

    it("names the maneuver each side chose", () => {
        const { atkCardData } = buildCombatCardData(withManeuver());
        expect(atkCardData.attackManeuver).toBe("Tempo Form");
        expect(atkCardData.defendManeuver).toBe("");
    });

    it("lists the extra Tactical Advantages for the side that earned them", () => {
        const { atkCardData } = buildCombatCardData(withManeuver());
        expect(atkCardData.numAtkTA).toBe(0);
        expect(atkCardData.atkManeuverTAs).toEqual({
            label: "SOHL.Chat.Attack.attackerManeuverTAs",
            rows: [
                { label: "SOHL.AttackResult.TacticalAdvantage.impact", value: 1 },
                { label: "SOHL.AttackResult.TacticalAdvantage.action", value: 1 },
            ],
        });
        expect(atkCardData.defManeuverTAs).toEqual({ label: "", rows: [] });
    });

    it("renders the maneuver, the labeled adjustment and the extra advantages", () => {
        const { atkCardData } = buildCombatCardData(withManeuver());
        const html = renderTemplateReal(CARD, {
            ...atkCardData,
            hasAttackInjury: false,
            hasDefendInjury: false,
        });
        expect(html).toContain("Maneuver: Tempo Form");
        expect(html).toContain("SOHL.AttackResult.TacticalAdvantage.action 1");
        expect(html).toMatch(/successLevelAdjustment<\/span>[\s\S]*?\+1</);
    });

    it("shows no maneuver row or extra advantages for a plain exchange", () => {
        const { atkCardData } = buildCombatCardData(combatResult());
        const html = renderTemplateReal(CARD, {
            ...atkCardData,
            hasAttackInjury: false,
            hasDefendInjury: false,
        });
        expect(html).not.toContain("Maneuver:");
        expect(html).not.toContain("extra TAs");
    });
});

afterEach(() => vi.restoreAllMocks());
describe("result-card item-directed damage acceptance", () => {
    it.each([false, true])(
        "addresses the blocking item in remapped layout %s",
        async (counterstrike) => {
            const result = combatResult({ blockedImpact: { total: 6 }, attackerLandsBlow: false });
            if (counterstrike) result.defendResult.testType = TEST_TYPE.COUNTERSTRIKE.id;
            const context = buildCombatCardData(result);
            const data = counterstrike ? context.cxCardData! : context.atkCardData;
            const spec = (CombatCards as any).buildCombatResultCardSpec(data);
            expect(spec.buttons).toEqual([
                expect.objectContaining({
                    action: "applyDamage",
                    handlerUuid: "Actor.bandit.Item.shield",
                    scope: { impact: 6, itemUuid: "Actor.bandit.Item.shield" },
                }),
            ]);
            const renderer = vi
                .spyOn(Helpers, "toHTMLWithTemplate")
                .mockImplementation(
                    async (template, data) => (await renderTemplateReal(template, data)) as any,
                );
            const html = await buildActionCard(spec);
            expect(html).toContain('data-handler-uuid="Actor.bandit.Item.shield"');
            expect(html).toContain('data-action="applyDamage"');
            expect(html).toContain('data-skip-dialog="true"');
            expect(data.hasAttackInjury).toBe(false);
            expect(data.hasDefendInjury).toBe(false);
            expect(renderer).toHaveBeenCalled();
        },
    );
    it("uses existing ownership gating without consuming or locking the button", () => {
        const button = { dataset: { handlerUuid: "Actor.bandit.Item.shield" }, remove: vi.fn() };
        const element = {
            querySelectorAll: (selector: string) =>
                selector === "button.action-card-button" ? [button] : [],
        } as any;
        gateActionCardButtons(element, () => ({ isOwner: true }));
        gateActionCardButtons(element, () => ({ isOwner: true }));
        expect(button.remove).not.toHaveBeenCalled();
        gateActionCardButtons(element, () => ({ isOwner: false }));
        expect(button.remove).toHaveBeenCalledOnce();
    });
});

describe("result-card posting adapter", () => {
    it.each(["block", "counterstrike", "informational"])(
        "posts %s results with literal template punctuation and escaped names",
        async (layout) => {
            const actorName = "Fighter {{actor}} <b>";
            const weaponName = "Blade {{unfinished <img>";
            const result = combatResult({
                attackResult: side({ name: actorName, weapon: weaponName }),
                defendResult: side({ name: `Defender ${actorName}`, weapon: weaponName }),
                blockedImpact: layout === "informational" ? undefined : { total: 6 },
                weaponDamageSide: layout === "informational" ? "none" : "defender",
                attackerLandsBlow: false,
            });
            if (layout === "counterstrike")
                result.defendResult.testType = TEST_TYPE.COUNTERSTRIKE.id;
            const cards = buildCombatCardData(result);
            const data = layout === "counterstrike" ? cards.cxCardData! : cards.atkCardData;
            const originalFoundry = (globalThis as any).foundry;
            const posted: any[] = [];
            vi.stubGlobal("Handlebars", Handlebars);
            vi.stubGlobal("foundry", {
                ...originalFoundry,
                utils: { ...originalFoundry.utils, cleanHTML: (html: string) => html },
                applications: {
                    ...originalFoundry.applications,
                    handlebars: { renderTemplate: renderTemplateReal },
                },
            });
            const chatMessage = {
                applyMode: (message: any, mode: string) => {
                    message.mode = mode;
                    message.whisper = ["gm-user"];
                },
                create: async (message: any) => {
                    posted.push(message);
                    return message;
                },
            };
            vi.stubGlobal("ChatMessage", chatMessage);
            (globalThis as any).foundry.documents = {
                ...originalFoundry.documents,
                ChatMessage: chatMessage,
            };
            vi.spyOn(Helpers, "toHTMLWithTemplate").mockImplementation((template, data) =>
                RealHelpers.toHTMLWithTemplate(toFilePath(template), data),
            );
            vi.spyOn(Helpers, "toHTMLWithContent").mockImplementation((content, data) =>
                RealHelpers.toHTMLWithContent(toHTMLString(content), data),
            );
            vi.spyOn(Helpers, "fvttCreateChatMessage").mockImplementation(
                RealHelpers.fvttCreateChatMessage,
            );
            vi.spyOn(Helpers, "fvttApplyRollMode").mockImplementation(
                RealHelpers.fvttApplyRollMode,
            );
            try {
                const speaker = new SohlSpeaker({
                    alias: actorName,
                    actor: "actor",
                    rollMode: "gmroll",
                });
                const message = await postActionCard(
                    speaker,
                    CombatCards.buildCombatResultCardSpec(data),
                );
                expect(posted).toHaveLength(1);
                expect(message).toBe(posted[0]);
                expect(posted[0].content).toContain("{{actor}}");
                expect(posted[0].content).toContain("{{unfinished");
                expect(posted[0].content).toContain("&lt;b&gt;");
                expect(posted[0].content).toContain("&lt;img&gt;");
                expect(posted[0].content).not.toContain("<img>");
                expect(posted[0].speaker).toMatchObject({ alias: actorName, actor: "actor" });
                expect(posted[0].mode).toBe("gm");
                expect(posted[0].whisper).toEqual(["gm-user"]);
                expect(posted[0]).not.toHaveProperty("rollMode");
                if (layout === "informational") {
                    expect(posted[0].content).not.toContain('data-action="applyDamage"');
                } else {
                    expect(posted[0].content).toContain(
                        'data-handler-uuid="Actor.bandit.Item.shield"',
                    );
                    expect(posted[0].content).toContain('data-action="applyDamage"');
                    expect(posted[0].content).toContain("&quot;impact&quot;:6");
                }
                await speaker.toChat(
                    toFilePath("systems/sohl/templates/chat/action-card.hbs"),
                    { content: posted[0].content, flags: { sohl: { result: "blocked" } } },
                    {
                        user: "posting-owner",
                        rollMode: "blindroll",
                        flavor: "Exchange",
                        sound: "dice.ogg",
                    },
                );
                expect(posted[1]).toMatchObject({
                    flags: { sohl: { result: "blocked" } },
                    user: "posting-owner",
                    mode: "blind",
                    flavor: "Exchange",
                    sound: "dice.ogg",
                    speaker: posted[0].speaker,
                });
                expect(posted[1].content).toContain("{{unfinished");
            } finally {
                vi.unstubAllGlobals();
            }
        },
    );
    it("keeps a normal informational card identical when no damage offer exists", async () => {
        vi.spyOn(Helpers, "toHTMLWithTemplate").mockImplementation(
            async (template, data) => (await renderTemplateReal(template, data)) as any,
        );
        const { atkCardData } = buildCombatCardData(combatResult({ weaponDamageSide: "none" }));
        const spec = (CombatCards as any).buildCombatResultCardSpec(atkCardData);
        expect(spec.buttons).toEqual([]);
        expect(await buildActionCard(spec)).toBe(await renderTemplateReal(CARD, atkCardData));
    });
});
