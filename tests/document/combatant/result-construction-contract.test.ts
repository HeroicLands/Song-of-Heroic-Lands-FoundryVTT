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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Helpers from "@src/core/FoundryHelpers";
import {
    buildAttackResult,
    buildBlockMasteryLevel,
    combatManeuverTestFor,
} from "@src/document/combatant/logic/SohlCombatantLogic";
import { showAttackDialog } from "@src/document/combatant/logic/combatant-dialogs";
import { strikeModeOfferedCombatManeuvers } from "@src/entity/strikemode/combatManeuverOffer";
import { AttackResult } from "@src/entity/result/AttackResult";
import { DefendResult } from "@src/entity/result/DefendResult";
import { CombatResult } from "@src/entity/result/CombatResult";
import { MasteryLevelModifier } from "@src/entity/modifier/MasteryLevelModifier";
import { ImpactModifier } from "@src/entity/modifier/ImpactModifier";
import { SimpleRoll } from "@src/entity/roll/SimpleRoll";
import { MeleeStrikeMode } from "@src/entity/strikemode/MeleeStrikeMode";
import { makeCombatantLogic, makeMockActor } from "@tests/mocks/logicHarness";
import { SohlSpeaker } from "@src/core/logic/SohlSpeaker";
import { TEST_TYPE, ITEM_KIND } from "@src/utils/constants";
import { applyGoverningToModifier } from "@src/entity/strikemode/governing";
import type { CombatManeuverData } from "@src/entity/strikemode/combatManeuver";

const resolved = new Map<string, any>();
beforeEach(() =>
    vi.spyOn(Helpers, "fvttLogicFromUuidSync").mockImplementation((uuid) => resolved.get(uuid)),
);
afterEach(() => {
    resolved.clear();
    vi.restoreAllMocks();
});
function fixture(id: string) {
    const actor = makeMockActor({ id });
    const speaker = new SohlSpeaker({ user: `${id}-owner` });
    actor.getSpeaker.mockReturnValue(speaker);
    const parent = makeCombatantLogic({ actor });
    parent.data.uuid = `Combatant.${id}`;
    const token: any = {
        uuid: `Scene.arena.Token.${id}`,
        actor,
        actorLogic: actor.logic,
        name: id,
    };
    resolved.set(parent.uuid, parent);
    resolved.set(token.uuid, token);
    const mode: any = Object.create(MeleeStrikeMode.prototype);
    const pointer = { itemUuid: `Actor.${id}.Item.weapon`, smId: "cut" };
    Object.assign(mode, {
        type: "melee",
        shortcode: "cut",
        traits: {},
        name: "Cut",
        attack: new MasteryLevelModifier(parent).setBase(50),
        defense: {
            block: new MasteryLevelModifier(parent).setBase(50),
            counterstrike: new MasteryLevelModifier(parent).setBase(50),
        },
    });
    Object.defineProperty(mode, "pointerData", { value: pointer });
    resolved.set(pointer.itemUuid, { kind: ITEM_KIND.WEAPONGEAR, strikeModes: [mode] });
    const impact = new ImpactModifier(
        { roll: { numDice: 1, dieFaces: 6 }, aspect: "edged" } as any,
        { parent },
    ).setBase(2);
    const roll = new SimpleRoll({ numDice: 1, dieFaces: 100 }, { parent });
    roll.setRolls([25]);
    const attack = () =>
        new AttackResult(
            {
                mode: pointer,
                combatantUuid: parent.uuid,
                tokenUuid: token.uuid,
                masteryLevelModifier: mode.attack,
                impact,
                roll,
                testType: TEST_TYPE.AUTOCOMBATMELEE.id,
            } as any,
            { parent, chatSpeaker: speaker },
        );
    return { actor, parent, token, mode, pointer, impact, roll, speaker, attack };
}

/** Precision Strike: +10 attack, +1 success level, +1 impact, spread −3, +15 block. */
const PRECISION_STRIKE: CombatManeuverData = {
    shortcode: "precisionstrike",
    name: "Precision Strike",
    weaponCategory: ["sword"],
    aspects: ["edged"],
    traits: {},
    addlTAs: { impact: 0, action: 0, setup: 0, precision: 0 },
    impact: { modifier: 1 },
    spread: { modifier: -3 },
    attack: { disabled: false, modifier: 10, successLevelMod: 1 },
    defense: {
        block: { disabled: false, modifier: 15, successLevelMod: 0 },
        counterstrike: { disabled: false, modifier: 0, successLevelMod: 0 },
    },
};

/**
 * A strike mode's combat modifier governed as a weapon's is: the mode's own
 * delta, then Melee's base and delta folded in. Melee is 50 with a +5 delta;
 * the art that teaches the maneuver is 70 with a +2 delta.
 */
function governedLevels(parent: any, abbrev: string, own: number) {
    const melee = new MasteryLevelModifier(parent).setBase(50);
    melee.add("Melee Bonus", "MlB", 5);
    const art = new MasteryLevelModifier(parent).setBase(70);
    art.add("Art Bonus", "ArtB", 2);
    const live = new MasteryLevelModifier(parent);
    live.add("Mode Modifier", abbrev, own);
    applyGoverningToModifier(live, melee);
    return { melee, art, live };
}
describe("actual result constructors at automated combat boundaries", () => {
    it("builds an actual AttackResult with live mode/combatant/token and the bound speaker", () => {
        const f = fixture("attacker");
        const result = buildAttackResult({
            attackML: f.mode.attack,
            impact: f.impact,
            parent: f.parent,
            mode: f.pointer,
            tokenLogic: f.token,
            testType: TEST_TYPE.AUTOCOMBATMELEE.id,
            roll: f.roll,
            aimBodyPartCode: "leftarm",
            spread: 4,
        } as any);
        expect(result).toBeInstanceOf(AttackResult);
        expect(result.combatant).toBe(f.parent);
        expect(result.mode).toBe(f.mode);
        expect(result.token).toBe(f.token);
        expect(result.speaker).toBe(f.speaker);
        expect(result.toJSON()).toMatchObject({
            combatantUuid: f.parent.uuid,
            tokenUuid: f.token.uuid,
            mode: f.pointer,
        });
        expect(result.aimBodyPartCode).toBe("leftarm");
        expect(result.spread).toBe(4);
    });
    it("folds a chosen maneuver into the result's clones and leaves the strike mode unchanged", () => {
        const f = fixture("attacker");
        const result = buildAttackResult({
            attackML: f.mode.attack,
            impact: f.impact,
            parent: f.parent,
            mode: f.pointer,
            testType: TEST_TYPE.AUTOCOMBATMELEE.id,
            roll: f.roll,
            spread: 4,
            maneuver: {
                chosen: {
                    testKind: "attack",
                    skillCode: "pathofbreath",
                    maneuver: PRECISION_STRIKE,
                },
                teaching: new MasteryLevelModifier(f.parent).setBase(50),
            },
        });
        expect(result.masteryLevelModifier.get("TchAtk")?.numValue).toBe(10);
        expect(result.masteryLevelModifier.successLevelMod).toBe(0);
        expect(result.masteryLevelModifier.successLevelAdjustments).toEqual([
            { name: "Precision Strike", abbrev: "TchSL", value: 1 },
        ]);
        expect(result.combatManeuver?.maneuver.shortcode).toBe("precisionstrike");
        expect(result.impact.get("TchImp")?.numValue).toBe(1);
        expect(result.spread).toBe(1);
        expect(f.mode.attack.has("TchAtk")).toBe(false);
        expect(f.mode.attack.successLevelAdjustments).toEqual([]);
        expect(f.impact.has("TchImp")).toBe(false);
    });
    it("adds no maneuver delta when no maneuver is chosen", () => {
        const f = fixture("attacker");
        const result = buildAttackResult({
            attackML: f.mode.attack,
            impact: f.impact,
            parent: f.parent,
            mode: f.pointer,
            testType: TEST_TYPE.AUTOCOMBATMELEE.id,
            roll: f.roll,
            spread: 4,
        });
        for (const abbrev of ["TchAtk", "TchBlk", "TchCtr"]) {
            expect(result.masteryLevelModifier.has(abbrev)).toBe(false);
        }
        expect(result.impact.has("TchImp")).toBe(false);
        expect(result.spread).toBe(4);
    });
    it("tests a strike made with a maneuver against the skill that teaches it", () => {
        const f = fixture("attacker");
        const { melee, art, live } = governedLevels(f.parent, "AtkMod", 5);
        const result = buildAttackResult({
            attackML: live,
            impact: f.impact,
            parent: f.parent,
            mode: f.pointer,
            testType: TEST_TYPE.AUTOCOMBATMELEE.id,
            roll: f.roll,
            maneuver: {
                chosen: {
                    testKind: "attack",
                    skillCode: "pathofbreath",
                    maneuver: PRECISION_STRIKE,
                },
                teaching: art,
                governing: melee,
            },
        });
        const ml = result.masteryLevelModifier;
        expect(ml.base).toBe(70);
        expect(ml.has("MlB")).toBe(false);
        expect(ml.get("ArtB")?.numValue).toBe(2);
        expect(ml.get("AtkMod")?.numValue).toBe(5);
        expect(ml.get("TchAtk")?.numValue).toBe(10);
        expect(ml.effective).toBe(87);
        expect(live.base).toBe(50);
        expect(live.has("MlB")).toBe(true);
        expect(live.has("ArtB")).toBe(false);
    });
    it("disables a strike made with a maneuver whose teaching skill is disabled", () => {
        const f = fixture("attacker");
        const { melee, art, live } = governedLevels(f.parent, "AtkMod", 5);
        art.disabled = true;
        const result = buildAttackResult({
            attackML: live,
            impact: f.impact,
            parent: f.parent,
            mode: f.pointer,
            testType: TEST_TYPE.AUTOCOMBATMELEE.id,
            roll: f.roll,
            maneuver: {
                chosen: {
                    testKind: "attack",
                    skillCode: "pathofbreath",
                    maneuver: PRECISION_STRIKE,
                },
                teaching: art,
                governing: melee,
            },
        });
        expect(result.masteryLevelModifier.disabled).toBe("SOHL.ValueDelta.INFO.Dsbl");
    });
    it("copies the block modifier for a plain block and leaves it unchanged", () => {
        const f = fixture("defender");
        const { live } = governedLevels(f.parent, "BlkMod", 5);
        const ml = buildBlockMasteryLevel({ blockML: live, parent: f.parent });
        expect(ml).not.toBe(live);
        expect(ml.base).toBe(50);
        expect(ml.get("MlB")?.numValue).toBe(5);
        expect(ml.get("BlkMod")?.numValue).toBe(5);
        expect(ml.has("TchBlk")).toBe(false);
    });
    it("tests a block made with a maneuver against the skill that teaches it", () => {
        const f = fixture("defender");
        const { melee, art, live } = governedLevels(f.parent, "BlkMod", 5);
        const ml = buildBlockMasteryLevel({
            blockML: live,
            parent: f.parent,
            maneuver: {
                chosen: {
                    testKind: "block",
                    skillCode: "pathofbreath",
                    maneuver: PRECISION_STRIKE,
                },
                teaching: art,
                governing: melee,
            },
        });
        expect(ml.base).toBe(70);
        expect(ml.has("MlB")).toBe(false);
        expect(ml.get("ArtB")?.numValue).toBe(2);
        expect(ml.get("BlkMod")?.numValue).toBe(5);
        expect(ml.get("TchBlk")?.numValue).toBe(15);
        expect(live.has("TchBlk")).toBe(false);
        expect(live.base).toBe(50);
    });
    it("resumes a counterstrike from the canonical attacker without a target or speaker token", async () => {
        const source = fixture("attacker"),
            target = fixture("defender");
        Object.defineProperty(source.parent, "tokenLogic", { value: source.token });
        Object.defineProperty(target.parent, "tokenLogic", { value: target.token });
        source.actor.logic.body = { structure: { parts: [{ shortcode: "torso", locations: [] }] } };
        target.actor.logic.getUsableStrikeModes = () => [target.mode];
        Object.defineProperty(target.mode, "parent", { value: target.parent });
        Object.assign(target.mode, {
            impact: target.impact,
            spread: { effective: 0 },
            reach: { effective: 5 },
        });
        vi.spyOn(Helpers, "fvttRangeToTarget").mockReturnValue(0);
        vi.spyOn(CombatResult.prototype, "evaluate").mockResolvedValue(undefined as any);
        const composite = (await target.parent.automatedCounterstrikeResume({
            scope: { attackResult: source.attack() },
            speaker: target.speaker,
            skipDialog: true,
            noChat: true,
        } as any)) as unknown as CombatResult;
        expect(composite).toBeInstanceOf(CombatResult);
        expect(composite.defendResult).toBeInstanceOf(AttackResult);
        expect(composite.defendResult.testType).toBe(TEST_TYPE.COUNTERSTRIKE.id);
    });
    it.each(["automatedBlockResume", "automatedDodgeResume", "automatedIgnoreResume"])(
        "%s constructs a real defender result with the answering controller",
        async (method) => {
            const source = fixture("attacker"),
                target = fixture("defender");
            Object.defineProperty(target.parent, "tokenLogic", { value: target.token });
            const attack = source.attack();
            const dodge = new MasteryLevelModifier(target.parent).setBase(40);
            vi.spyOn(target.actor.logic, "getItemLogic").mockImplementation((...args: unknown[]) =>
                args[0] === "dge" ? ({ masteryLevel: dodge } as any) : undefined,
            );
            Object.defineProperty(target.actor.logic, "allLogics", {
                configurable: true,
                value: [
                    {
                        kind: "weapongear",
                        strikeModes: [target.mode],
                        data: { kind: "weapongear" },
                    },
                ],
            });
            // Preserve the actual CombatResult/DefendResult constructors; this check
            // targets the boundary data, not already-tested combat arithmetic.
            vi.spyOn(CombatResult.prototype, "evaluate").mockResolvedValue(undefined as any);
            const composite = await target.parent[method]({
                scope: { attackResult: attack },
                speaker: target.speaker,
                token: undefined,
                skipDialog: true,
                noChat: true,
            });
            expect(composite.defendResult).toBeInstanceOf(DefendResult);
            expect(composite.defendResult.combatant).toBe(target.parent);
            expect(composite.defendResult.token).toBe(target.token);
            expect(composite.defendResult.speaker).toBe(target.speaker);
            expect(composite.defendResult.toJSON()).toMatchObject({
                combatantUuid: target.parent.uuid,
                tokenUuid: target.token.uuid,
            });
        },
    );

    describe("a combat maneuver chosen in the dialogs", () => {
        /**
         * Give the fixture's actor Melee (50, +5) and Path of Breath (70, +2),
         * which teaches Precision Strike, and make the fixture's mode a sword
         * cut governed by Melee.
         */
        function withArt(f: ReturnType<typeof fixture>) {
            const { melee, art } = governedLevels(f.parent, "AtkMod", 5);
            const skills: Record<string, any> = {
                melee: { name: "Melee", masteryLevel: melee, data: { shortcode: "melee" } },
                pathofbreath: {
                    name: "Path of Breath",
                    masteryLevel: art,
                    data: { shortcode: "pathofbreath", combatManeuvers: [PRECISION_STRIKE] },
                },
            };
            vi.spyOn(f.actor.logic, "getItemLogic").mockImplementation(
                (...args: unknown[]) => skills[String(args[0])],
            );
            Object.defineProperty(f.actor.logic, "logicTypes", {
                configurable: true,
                value: { skill: Object.values(skills) },
            });
            Object.assign(f.mode, {
                assocSkillCode: "melee",
                weaponCategory: undefined,
                aspect: "edged",
                type: "melee",
            });
            Object.defineProperty(f.mode, "parent", {
                configurable: true,
                value: { actorLogic: f.actor.logic, weaponCategory: "sword" },
            });
            f.mode.attack = new MasteryLevelModifier(f.parent);
            f.mode.attack.add("Mode Modifier", "AtkMod", 5);
            applyGoverningToModifier(f.mode.attack, melee);
            f.mode.defense.block = new MasteryLevelModifier(f.parent);
            f.mode.defense.block.add("Mode Modifier", "BlkMod", 5);
            applyGoverningToModifier(f.mode.defense.block, melee);
            return { melee, art };
        }

        it("resolves the teaching and governing skills from the actor", () => {
            const f = fixture("attacker");
            const { melee, art } = withArt(f);
            const [offer] = strikeModeOfferedCombatManeuvers(f.mode, "attack");
            const test = combatManeuverTestFor(f.mode, offer);
            expect(test?.teaching).toBe(art);
            expect(test?.governing).toBe(melee);
            expect(test?.chosen).toEqual({
                maneuver: PRECISION_STRIKE,
                testKind: "attack",
                skillCode: "pathofbreath",
            });
            expect(test?.chosen.maneuver).not.toBe(PRECISION_STRIKE);
        });

        it("takes a combat technique's own mastery level as the governing one", () => {
            const f = fixture("attacker");
            const { art } = withArt(f);
            const own = new MasteryLevelModifier(f.parent).setBase(40);
            Object.defineProperty(f.mode, "parent", {
                configurable: true,
                value: { kind: ITEM_KIND.SKILL, actorLogic: f.actor.logic, masteryLevel: own },
            });
            f.mode.assocSkillCode = null;
            const test = combatManeuverTestFor(f.mode, {
                maneuver: PRECISION_STRIKE,
                testKind: "attack",
                skillCode: "pathofbreath",
            });
            expect(test?.teaching).toBe(art);
            expect(test?.governing).toBe(own);
        });

        it("resolves nothing when the teaching skill is not on the actor", () => {
            const f = fixture("attacker");
            withArt(f);
            expect(
                combatManeuverTestFor(f.mode, {
                    maneuver: PRECISION_STRIKE,
                    testKind: "attack",
                    skillCode: "charissa",
                }),
            ).toBeUndefined();
        });

        it("applies the maneuver picked in the attack dialog to the attack result", async () => {
            const f = fixture("attacker");
            withArt(f);
            vi.spyOn(Helpers, "dialog").mockImplementation(async (spec: any) =>
                spec.callback({ modeIdx: "0", aim: "thorax", "maneuver-0": "0" }, "ok"),
            );
            const picked = await showAttackDialog(
                "Attack",
                { thorax: "Thorax" },
                "thorax",
                [f.mode],
                0,
                [strikeModeOfferedCombatManeuvers(f.mode, "attack")],
            );
            expect(picked?.maneuver?.maneuver.shortcode).toBe("precisionstrike");
            const result = buildAttackResult({
                attackML: f.mode.attack,
                impact: f.impact,
                parent: f.parent,
                mode: f.pointer,
                testType: TEST_TYPE.AUTOCOMBATMELEE.id,
                roll: f.roll,
                maneuver: combatManeuverTestFor(f.mode, {
                    maneuver: picked!.maneuver!.maneuver,
                    testKind: "attack",
                    skillCode: picked!.maneuver!.skillCode,
                }),
            });
            const ml = result.masteryLevelModifier;
            expect(ml.base).toBe(70);
            expect(ml.has("MlB")).toBe(false);
            expect(ml.get("TchAtk")?.numValue).toBe(10);
            expect(ml.successLevelAdjustments).toEqual([
                { name: "Precision Strike", abbrev: "TchSL", value: 1 },
            ]);
            expect(result.combatManeuver?.skillCode).toBe("pathofbreath");
            expect(result.toJSON()).toMatchObject({
                combatManeuver: { skillCode: "pathofbreath", testKind: "attack" },
            });
        });

        /** Run a block resume against an attack, answering the dialog with `form`. */
        async function block(form: Record<string, unknown> | undefined) {
            const source = fixture("attacker"),
                target = fixture("defender");
            Object.defineProperty(target.parent, "tokenLogic", { value: target.token });
            withArt(target);
            Object.defineProperty(target.actor.logic, "allLogics", {
                configurable: true,
                value: [
                    {
                        kind: "weapongear",
                        strikeModes: [target.mode],
                        data: { kind: "weapongear" },
                    },
                ],
            });
            const dlg = vi
                .spyOn(Helpers, "dialog")
                .mockImplementation(async (spec: any) => spec.callback(form ?? {}, "ok"));
            vi.spyOn(CombatResult.prototype, "evaluate").mockResolvedValue(undefined as any);
            const composite = await target.parent.automatedBlockResume({
                scope: { attackResult: source.attack() },
                speaker: target.speaker,
                token: undefined,
                skipDialog: form === undefined,
                noChat: true,
            } as any);
            return { composite: composite as unknown as CombatResult, dlg };
        }

        it("applies the maneuver picked in the block dialog and records it on the result", async () => {
            const { composite } = await block({ choice: "0", "maneuver-0": "0" });
            const defend = composite.defendResult as DefendResult;
            expect(defend.combatManeuver?.maneuver.shortcode).toBe("precisionstrike");
            expect(defend.masteryLevelModifier.base).toBe(70);
            expect(defend.masteryLevelModifier.get("TchBlk")?.numValue).toBe(15);
            expect(defend.masteryLevelModifier.get("BlkMod")?.numValue).toBe(5);
        });

        it("blocks with the plain strike mode when the player leaves the maneuver at none", async () => {
            const { composite } = await block({ choice: "0", "maneuver-0": "" });
            const defend = composite.defendResult as DefendResult;
            expect(defend.combatManeuver).toBeUndefined();
            expect(defend.masteryLevelModifier.base).toBe(50);
            expect(defend.masteryLevelModifier.has("TchBlk")).toBe(false);
        });

        it("chooses no maneuver when the block dialog is skipped", async () => {
            const { composite, dlg } = await block(undefined);
            expect(dlg).not.toHaveBeenCalled();
            expect((composite.defendResult as DefendResult).combatManeuver).toBeUndefined();
        });
    });
});
