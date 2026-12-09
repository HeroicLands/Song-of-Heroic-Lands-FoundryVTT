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

import { describe, it, expect } from "vitest";
import { brandLogic } from "@tests/mocks/brandLogic";
import { MeleeStrikeMode } from "@src/entity/strikemode/MeleeStrikeMode";
import { MissileStrikeMode } from "@src/entity/strikemode/MissileStrikeMode";
import { MasteryLevelModifier } from "@src/entity/modifier/MasteryLevelModifier";
import { ImpactModifier } from "@src/entity/modifier/ImpactModifier";
import type { CombatManeuverData } from "@src/entity/strikemode/combatManeuver";
import { applyGoverningToModifier, isDisabledByGoverning } from "@src/entity/strikemode/governing";
import {
    COMBAT_MANEUVER_DELTA,
    applyCombatManeuver,
    combatManeuverMatches,
    combatManeuverModeFacts,
    combatManeuverSources,
    combatManeuverSpread,
    combatManeuverTacticalAdvantages,
    offeredCombatManeuvers,
    resolveWeaponCategory,
    strikeModeOfferedCombatManeuvers,
    testWithCombatManeuver,
    type CombatManeuverModeFacts,
    type CombatManeuverSource,
} from "@src/entity/strikemode/combatManeuverOffer";

type ManeuverOverrides = Partial<Omit<CombatManeuverData, "defense">> & {
    defense?: Partial<CombatManeuverData["defense"]>;
};

/** A maneuver with every adjustment at the value that changes nothing. */
function maneuver(overrides: ManeuverOverrides = {}): CombatManeuverData {
    const off = () => ({ disabled: false, modifier: 0, successLevelMod: 0 });
    const { defense, ...rest } = overrides;
    return {
        shortcode: "plain",
        name: "Plain",
        weaponCategory: ["sword"],
        aspects: [],
        traits: {},
        addlTAs: { impact: 0, action: 0, setup: 0, precision: 0 },
        impact: { modifier: 0 },
        spread: { modifier: 0 },
        attack: off(),
        ...rest,
        defense: { block: off(), counterstrike: off(), ...defense },
    };
}

function source(maneuvers: CombatManeuverData[], shortcode = "pathofbreath"): CombatManeuverSource {
    return { name: "Path of Breath", shortcode, combatManeuvers: maneuvers };
}

const SWORD_EDGED: CombatManeuverModeFacts = {
    weaponCategory: "sword",
    aspect: "edged",
    isMelee: true,
};

const PARENT = brandLogic({
    actor: null,
    data: { kind: "weapongear" },
    name: "Test Weapon",
    label: "Test Weapon",
    speaker: {},
}) as any;

function testModifiers() {
    return {
        masteryLevel: new MasteryLevelModifier(PARENT).setBase(50),
        impact: new ImpactModifier({ roll: { numDice: 1, dieFaces: 6 }, aspect: "edged" } as any, {
            parent: PARENT,
        }).setBase(2),
    };
}

describe("resolveWeaponCategory", () => {
    it("takes the category the strike mode states", () => {
        expect(resolveWeaponCategory("knife", "sword")).toBe("knife");
    });

    it("falls back to the weapon's category when the mode states none", () => {
        expect(resolveWeaponCategory(undefined, "sword")).toBe("sword");
        expect(resolveWeaponCategory(null, "sword")).toBe("sword");
    });

    it("is undefined when neither states a category", () => {
        expect(resolveWeaponCategory(undefined, undefined)).toBeUndefined();
        expect(resolveWeaponCategory("not-a-category", null)).toBeUndefined();
    });
});

describe("combatManeuverMatches", () => {
    it("matches when the category and the aspect both match", () => {
        expect(combatManeuverMatches(maneuver({ aspects: ["edged"] }), SWORD_EDGED)).toBe(true);
    });

    it("does not match a mode of another category", () => {
        const m = maneuver({ weaponCategory: ["axe"], aspects: ["edged"] });
        expect(combatManeuverMatches(m, SWORD_EDGED)).toBe(false);
    });

    it("matches any listed category", () => {
        const m = maneuver({ weaponCategory: ["punch", "kick"], aspects: ["blunt"] });
        const kick = { weaponCategory: "kick", aspect: "blunt", isMelee: true } as const;
        expect(combatManeuverMatches(m, kick)).toBe(true);
    });

    it("does not match a mode of another aspect", () => {
        const m = maneuver({ aspects: ["piercing"] });
        expect(combatManeuverMatches(m, SWORD_EDGED)).toBe(false);
    });

    it("matches a mode that does no damage through a null aspect", () => {
        const m = maneuver({ weaponCategory: ["trip"], aspects: [null] });
        const trip = { weaponCategory: "trip", aspect: undefined, isMelee: true } as const;
        expect(combatManeuverMatches(m, trip)).toBe(true);
    });

    it("does not match a damaging mode through a null aspect alone", () => {
        const m = maneuver({ aspects: [null] });
        expect(combatManeuverMatches(m, SWORD_EDGED)).toBe(false);
    });

    it("does not match a mode that does no damage when null is not listed", () => {
        const m = maneuver({ weaponCategory: ["hold"], aspects: ["blunt"] });
        const hold = { weaponCategory: "hold", aspect: undefined, isMelee: true } as const;
        expect(combatManeuverMatches(m, hold)).toBe(false);
    });

    it("matches every aspect when the aspects list is empty, no damage included", () => {
        const m = maneuver({ weaponCategory: ["sword", "trip"], aspects: [] });
        expect(combatManeuverMatches(m, SWORD_EDGED)).toBe(true);
        expect(combatManeuverMatches(m, { ...SWORD_EDGED, aspect: "piercing" })).toBe(true);
        const trip = { weaponCategory: "trip", aspect: undefined, isMelee: true } as const;
        expect(combatManeuverMatches(m, trip)).toBe(true);
    });

    it("matches no mode when the category list is empty", () => {
        const m = maneuver({ weaponCategory: [] });
        expect(combatManeuverMatches(m, SWORD_EDGED)).toBe(false);
    });

    it("matches no maneuver when the mode has no category", () => {
        const m = maneuver();
        expect(combatManeuverMatches(m, { ...SWORD_EDGED, weaponCategory: undefined })).toBe(false);
    });
});

describe("combatManeuverModeFacts", () => {
    const data: MeleeStrikeMode.Data = {
        type: "melee",
        shortcode: "cut",
        name: "Cut",
        minParts: 1,
        assocSkillCode: null,
        lengthBase: 4,
        attack: { spread: 10, modifier: 0 },
        impactBase: { numDice: 1, die: 6, modifier: 0, aspect: "edged" },
        traits: {},
        defense: { block: {}, counterstrike: {} },
    };

    it("takes the weapon's category for a mode that states none", () => {
        const weapon = brandLogic({ ...PARENT, weaponCategory: "sword" });
        const sm = new MeleeStrikeMode(data, weapon, "cut");
        expect(combatManeuverModeFacts(sm)).toEqual(SWORD_EDGED);
    });

    it("keeps the mode's own category over the weapon's", () => {
        const weapon = brandLogic({ ...PARENT, weaponCategory: "sword" });
        const sm = new MeleeStrikeMode({ ...data, weaponCategory: "knife" }, weapon, "cut");
        expect(combatManeuverModeFacts(sm).weaponCategory).toBe("knife");
    });

    it("reads a mode with no aspect as one that does no damage", () => {
        const sm = new MeleeStrikeMode(
            {
                ...data,
                weaponCategory: "trip",
                impactBase: { ...data.impactBase, aspect: null },
            },
            PARENT,
            "trip",
        );
        expect(combatManeuverModeFacts(sm)).toEqual({
            weaponCategory: "trip",
            aspect: undefined,
            isMelee: true,
        });
    });
});

describe("offeredCombatManeuvers", () => {
    it("offers every matching maneuver with its teaching skill and test kind", () => {
        const heron = maneuver({ shortcode: "heron", name: "Heron", aspects: ["edged"] });
        const offered = offeredCombatManeuvers(SWORD_EDGED, "attack", [source([heron])]);
        expect(offered).toEqual([
            {
                skillCode: "pathofbreath",
                skillName: "Path of Breath",
                testKind: "attack",
                maneuver: heron,
            },
        ]);
    });

    it("leaves out maneuvers that do not match", () => {
        const axe = maneuver({ weaponCategory: ["axe"] });
        const piercing = maneuver({ aspects: ["piercing"] });
        expect(offeredCombatManeuvers(SWORD_EDGED, "attack", [source([axe, piercing])])).toEqual(
            [],
        );
    });

    it("leaves out a maneuver disabled for the test kind and offers it for the others", () => {
        const guard = maneuver({ attack: { disabled: true, modifier: 0, successLevelMod: 0 } });
        expect(offeredCombatManeuvers(SWORD_EDGED, "attack", [source([guard])])).toEqual([]);
        expect(offeredCombatManeuvers(SWORD_EDGED, "block", [source([guard])])).toHaveLength(1);
        expect(
            offeredCombatManeuvers(SWORD_EDGED, "counterstrike", [source([guard])]),
        ).toHaveLength(1);
    });

    it("offers a missile mode nothing for a defense test", () => {
        const bow = { weaponCategory: "bow", aspect: "piercing", isMelee: false } as const;
        const aimed = maneuver({ weaponCategory: ["bow"] });
        expect(offeredCombatManeuvers(bow, "attack", [source([aimed])])).toHaveLength(1);
        expect(offeredCombatManeuvers(bow, "block", [source([aimed])])).toEqual([]);
        expect(offeredCombatManeuvers(bow, "counterstrike", [source([aimed])])).toEqual([]);
    });

    it("offers both maneuvers that share a category and an aspect, choosing neither", () => {
        const lock = maneuver({ shortcode: "lock", weaponCategory: ["hold"], aspects: [null] });
        const choke = maneuver({ shortcode: "choke", weaponCategory: ["hold"], aspects: [null] });
        const hold = { weaponCategory: "hold", aspect: undefined, isMelee: true } as const;
        const offered = offeredCombatManeuvers(hold, "attack", [source([lock, choke], "charissa")]);
        expect(offered.map((o) => o.maneuver.shortcode)).toEqual(["lock", "choke"]);
    });

    it("gathers maneuvers across skills in order", () => {
        const a = maneuver({ shortcode: "a" });
        const b = maneuver({ shortcode: "b" });
        const offered = offeredCombatManeuvers(SWORD_EDGED, "attack", [
            source([a], "first"),
            source([], "empty"),
            source([b], "second"),
        ]);
        expect(offered.map((o) => [o.skillCode, o.maneuver.shortcode])).toEqual([
            ["first", "a"],
            ["second", "b"],
        ]);
    });

    it("offers a maneuver carrying Precision on a melee category", () => {
        const point = maneuver({
            shortcode: "pointstrike",
            weaponCategory: ["punch", "kick"],
            aspects: ["blunt"],
            addlTAs: { impact: 0, action: 0, setup: 0, precision: 1 },
        });
        const punch = { weaponCategory: "punch", aspect: "blunt", isMelee: true } as const;
        expect(offeredCombatManeuvers(punch, "attack", [source([point])])).toHaveLength(1);
    });
});

describe("combatManeuverSources and strikeModeOfferedCombatManeuvers", () => {
    const heron = maneuver({ shortcode: "heron", name: "Heron", aspects: ["edged"] });
    const actorLogic = {
        logicTypes: {
            skill: [
                { name: "Melee", data: { shortcode: "melee" } },
                {
                    name: "Path of Breath",
                    data: { shortcode: "pathofbreath", combatManeuvers: [heron] },
                },
            ],
        },
    };

    it("reads one source per skill, a skill without the list teaching none", () => {
        expect(combatManeuverSources(actorLogic)).toEqual([
            { name: "Melee", shortcode: "melee", combatManeuvers: [] },
            { name: "Path of Breath", shortcode: "pathofbreath", combatManeuvers: [heron] },
        ]);
        expect(combatManeuverSources(null)).toEqual([]);
    });

    it("offers the actor's maneuvers for a live strike mode and leaves the mode unchanged", () => {
        const weapon = brandLogic({ ...PARENT, weaponCategory: "sword", actorLogic });
        const sm = new MeleeStrikeMode(
            {
                type: "melee",
                shortcode: "cut",
                name: "Cut",
                minParts: 1,
                assocSkillCode: null,
                lengthBase: 4,
                attack: { spread: 10, modifier: 5 },
                impactBase: { numDice: 1, die: 6, modifier: 0, aspect: "edged" },
                traits: {},
                defense: { block: { modifier: 5 }, counterstrike: {} },
            },
            weapon,
            "cut",
        );
        const offered = strikeModeOfferedCombatManeuvers(sm, "attack");
        expect(offered.map((o) => o.maneuver.shortcode)).toEqual(["heron"]);
        for (const mod of [sm.attack, sm.defense.block, sm.defense.counterstrike]) {
            for (const abbrev of Object.values(COMBAT_MANEUVER_DELTA)) {
                expect(mod.has(abbrev)).toBe(false);
            }
        }
        expect(sm.impact.has(COMBAT_MANEUVER_DELTA.impact)).toBe(false);
    });

    it("offers nothing for a strike mode with no owning actor", () => {
        const sm = new MissileStrikeMode(
            {
                type: "missile",
                shortcode: "shoot",
                name: "Shoot",
                minParts: 2,
                assocSkillCode: null,
                weaponCategory: "bow",
                baseRangeBase: 100,
                drawBase: 0,
                attack: { modifier: 0 },
                impactBase: { numDice: 1, die: 6, modifier: 0, aspect: "piercing" },
                traits: {},
            } as any,
            PARENT,
            "shoot",
        );
        expect(strikeModeOfferedCombatManeuvers(sm, "attack")).toEqual([]);
    });
});

describe("applyCombatManeuver", () => {
    const adjust = { disabled: false, modifier: 10, successLevelMod: 1 };

    it("adds the attack modifier as TchAtk, the impact as TchImp and the success-level adjustment", () => {
        const t = testModifiers();
        const m = maneuver({ name: "Precision Strike", attack: adjust, impact: { modifier: 2 } });
        applyCombatManeuver(t, { maneuver: m, testKind: "attack" });
        expect(t.masteryLevel.get("TchAtk")).toMatchObject({ name: "Precision Strike" });
        expect(t.masteryLevel.get("TchAtk")?.numValue).toBe(10);
        expect(t.masteryLevel.effective).toBe(60);
        expect(t.masteryLevel.successLevelAdjustments).toEqual([
            { name: "Precision Strike", abbrev: COMBAT_MANEUVER_DELTA.successLevel, value: 1 },
        ]);
        expect(t.masteryLevel.totalSuccessLevelMod).toBe(1);
        expect(t.impact.get("TchImp")?.numValue).toBe(2);
    });

    it("keeps the success-level adjustment apart from the dialog-set one", () => {
        const t = testModifiers();
        t.masteryLevel.successLevelMod = 2;
        const m = maneuver({ name: "Precision Strike", attack: adjust });
        applyCombatManeuver(t, { maneuver: m, testKind: "attack" });
        expect(t.masteryLevel.successLevelMod).toBe(2);
        expect(t.masteryLevel.totalSuccessLevelMod).toBe(3);
        // A player who rewrites the dialog's number leaves the maneuver's share alone.
        t.masteryLevel.successLevelMod = 0;
        expect(t.masteryLevel.totalSuccessLevelMod).toBe(1);
    });

    it("adds the block modifier as TchBlk and leaves the impact alone", () => {
        const t = testModifiers();
        const m = maneuver({ defense: { block: adjust }, impact: { modifier: 2 } });
        applyCombatManeuver(t, { maneuver: m, testKind: "block" });
        expect(t.masteryLevel.get("TchBlk")?.numValue).toBe(10);
        expect(t.masteryLevel.has("TchAtk")).toBe(false);
        expect(t.masteryLevel.totalSuccessLevelMod).toBe(1);
        expect(t.masteryLevel.successLevelMod).toBe(0);
        expect(t.impact.has("TchImp")).toBe(false);
    });

    it("adds the counterstrike modifier as TchCtr, with the impact", () => {
        const t = testModifiers();
        const m = maneuver({
            defense: { counterstrike: { disabled: false, modifier: -5, successLevelMod: 0 } },
            impact: { modifier: 1 },
        });
        applyCombatManeuver(t, { maneuver: m, testKind: "counterstrike" });
        expect(t.masteryLevel.get("TchCtr")?.numValue).toBe(-5);
        expect(t.masteryLevel.effective).toBe(45);
        expect(t.masteryLevel.successLevelAdjustments).toEqual([]);
        expect(t.impact.get("TchImp")?.numValue).toBe(1);
    });

    it("keeps the strike mode's own delta beside the maneuver's", () => {
        const t = testModifiers();
        t.masteryLevel.add("Attack Modifier", "AtkMod", 5);
        applyCombatManeuver(t, { maneuver: maneuver({ attack: adjust }), testKind: "attack" });
        expect(t.masteryLevel.get("AtkMod")?.numValue).toBe(5);
        expect(t.masteryLevel.get("TchAtk")?.numValue).toBe(10);
        expect(t.masteryLevel.effective).toBe(65);
    });

    it("adds no delta for a zero adjustment", () => {
        const t = testModifiers();
        applyCombatManeuver(t, { maneuver: maneuver(), testKind: "attack" });
        expect(t.masteryLevel.deltas).toHaveLength(0);
        expect(t.impact.has("TchImp")).toBe(false);
        expect(t.masteryLevel.successLevelAdjustments).toEqual([]);
    });

    it("disables a test the maneuver refuses, keeping an existing reason", () => {
        const t = testModifiers();
        const m = maneuver({ attack: { disabled: true, modifier: 0, successLevelMod: 0 } });
        applyCombatManeuver(t, { maneuver: m, testKind: "attack" });
        expect(t.masteryLevel.disabled).toBe("SOHL.CombatManeuver.Disabled.attack");

        const u = testModifiers();
        u.masteryLevel.disabled = "SOHL.StrikeMode.NoAttack";
        applyCombatManeuver(u, { maneuver: m, testKind: "attack" });
        expect(u.masteryLevel.disabled).toBe("SOHL.StrikeMode.NoAttack");
    });

    it("adjusts the mastery level alone when the test has no impact", () => {
        const t = { masteryLevel: new MasteryLevelModifier(PARENT).setBase(50) };
        const m = maneuver({ attack: adjust, impact: { modifier: 3 } });
        applyCombatManeuver(t, { maneuver: m, testKind: "attack" });
        expect(t.masteryLevel.get("TchAtk")?.numValue).toBe(10);
    });
});

describe("testWithCombatManeuver", () => {
    const adjust = { disabled: false, modifier: 10, successLevelMod: 0 };

    it("moves the test from the governing skill to the teaching skill", () => {
        const t = testModifiers();
        const governing = new MasteryLevelModifier(PARENT).setBase(50);
        governing.add("Melee Bonus", "MlB", 5);
        t.masteryLevel.addVM(governing);
        t.masteryLevel.add("Attack Modifier", "AtkMod", 5);
        t.masteryLevel.add("Prone", "Prone", -20);
        const teaching = new MasteryLevelModifier(PARENT).setBase(70);
        testWithCombatManeuver(t, {
            chosen: {
                maneuver: maneuver({ attack: adjust }),
                testKind: "attack",
                skillCode: "pathofbreath",
            },
            teaching,
            governing,
        });
        expect(t.masteryLevel.base).toBe(70);
        expect(t.masteryLevel.has("MlB")).toBe(false);
        expect(t.masteryLevel.get("AtkMod")?.numValue).toBe(5);
        expect(t.masteryLevel.get("Prone")?.numValue).toBe(-20);
        expect(t.masteryLevel.get("TchAtk")?.numValue).toBe(10);
        expect(t.masteryLevel.effective).toBe(65);
    });

    it("takes the teaching skill alone when no skill governs the mode", () => {
        const t = { masteryLevel: new MasteryLevelModifier(PARENT) };
        t.masteryLevel.add("Attack Modifier", "AtkMod", 5);
        const teaching = new MasteryLevelModifier(PARENT).setBase(60);
        teaching.add("Art Bonus", "ArtB", 3);
        testWithCombatManeuver(t, {
            chosen: { maneuver: maneuver(), testKind: "attack", skillCode: "pathofbreath" },
            teaching,
        });
        expect(t.masteryLevel.base).toBe(60);
        expect(t.masteryLevel.get("ArtB")?.numValue).toBe(3);
        expect(t.masteryLevel.effective).toBe(68);
    });

    it("lifts the governing skill's disabled reason and keeps the mode's own", () => {
        const governing = new MasteryLevelModifier(PARENT).setBase(50);
        governing.disabled = "SOHL.MasteryLevel.NoFateAvailable";
        const teaching = new MasteryLevelModifier(PARENT).setBase(70);
        const chosen = {
            maneuver: maneuver(),
            testKind: "attack" as const,
            skillCode: "pathofbreath",
        };

        const t = { masteryLevel: new MasteryLevelModifier(PARENT) };
        t.masteryLevel.disabled = governing.disabled;
        testWithCombatManeuver(t, { chosen, teaching, governing });
        expect(t.masteryLevel.disabled).toBe("");

        const u = { masteryLevel: new MasteryLevelModifier(PARENT) };
        u.masteryLevel.disabled = "SOHL.StrikeMode.NoAttack";
        testWithCombatManeuver(u, { chosen, teaching, governing });
        expect(u.masteryLevel.disabled).toBe("SOHL.StrikeMode.NoAttack");
    });

    describe("a strike mode disabled for its own reason", () => {
        const EFFECT_REASON = "SOHL.ValueModifier.disabledByEffect";
        const chosen = {
            maneuver: maneuver(),
            testKind: "attack" as const,
            skillCode: "pathofbreath",
        };

        /** A governing skill an Active Effect disabled, and an enabled teaching skill. */
        function levels() {
            const governing = new MasteryLevelModifier(PARENT).setBase(50);
            governing.setDisabledByEffect(EFFECT_REASON, "Cursed Arm");
            const teaching = new MasteryLevelModifier(PARENT).setBase(70);
            return { governing, teaching };
        }

        it("lifts the governing skill's effect reason that the fold copied", () => {
            const { governing, teaching } = levels();
            const t = { masteryLevel: new MasteryLevelModifier(PARENT) };
            applyGoverningToModifier(t.masteryLevel, governing);
            expect(isDisabledByGoverning(t.masteryLevel, governing)).toBe(true);
            testWithCombatManeuver(t, { chosen, teaching, governing });
            expect(t.masteryLevel.disabled).toBe("");
        });

        it("stays disabled when an effect on the mode writes the governing skill's reason after the fold", () => {
            const { governing, teaching } = levels();
            const t = { masteryLevel: new MasteryLevelModifier(PARENT) };
            applyGoverningToModifier(t.masteryLevel, governing);
            t.masteryLevel.setDisabledByEffect(EFFECT_REASON, "Rusted Blade");
            expect(isDisabledByGoverning(t.masteryLevel, governing)).toBe(false);
            testWithCombatManeuver(t, { chosen, teaching, governing });
            expect(t.masteryLevel.disabled).toBe(EFFECT_REASON);
            expect(t.masteryLevel.disabledByEffect).toBe("Rusted Blade");
        });

        it("stays disabled when an effect on the mode came before the fold", () => {
            const { governing, teaching } = levels();
            const t = { masteryLevel: new MasteryLevelModifier(PARENT) };
            t.masteryLevel.setDisabledByEffect(EFFECT_REASON, "Rusted Blade");
            applyGoverningToModifier(t.masteryLevel, governing);
            expect(t.masteryLevel.disabledByEffect).toBe("Rusted Blade");
            testWithCombatManeuver(t, { chosen, teaching, governing });
            expect(t.masteryLevel.disabled).toBe(EFFECT_REASON);
        });

        it("stays disabled for a destroyed weapon whose governing skill is disabled", () => {
            const { governing, teaching } = levels();
            const t = { masteryLevel: new MasteryLevelModifier(PARENT) };
            applyGoverningToModifier(t.masteryLevel, governing);
            t.masteryLevel.setDisabled("SOHL.WeaponGear.destroyed");
            testWithCombatManeuver(t, { chosen, teaching, governing });
            expect(t.masteryLevel.disabled).toBe("SOHL.WeaponGear.destroyed");
        });
    });
});

describe("combatManeuverSpread", () => {
    it("adds the spread adjustment, floored at 0", () => {
        expect(combatManeuverSpread(10, maneuver({ spread: { modifier: -2.5 } }))).toBe(7.5);
        expect(combatManeuverSpread(1, maneuver({ spread: { modifier: -4 } }))).toBe(0);
    });

    it("leaves the spread unchanged without a maneuver or an adjustment", () => {
        expect(combatManeuverSpread(10)).toBe(10);
        expect(combatManeuverSpread(10, maneuver())).toBe(10);
    });
});

describe("combatManeuverTacticalAdvantages", () => {
    const tempo = maneuver({ addlTAs: { impact: 1, action: 1, setup: 0, precision: 0 } });

    it("earns the maneuver's counts on a win", () => {
        expect(combatManeuverTacticalAdvantages(tempo, true)).toEqual({
            impact: 1,
            action: 1,
            setup: 0,
            precision: 0,
        });
    });

    it("earns nothing without a win or a maneuver", () => {
        const none = { impact: 0, action: 0, setup: 0, precision: 0 };
        expect(combatManeuverTacticalAdvantages(tempo, false)).toEqual(none);
        expect(combatManeuverTacticalAdvantages(undefined, true)).toEqual(none);
    });

    it("earns Precision on a melee-only maneuver", () => {
        const point = maneuver({
            weaponCategory: ["punch", "kick"],
            addlTAs: { impact: 0, action: 0, setup: 0, precision: 1 },
        });
        expect(combatManeuverTacticalAdvantages(point, true).precision).toBe(1);
    });

    it("returns a copy the caller may change", () => {
        const counts = combatManeuverTacticalAdvantages(tempo, true);
        counts.impact = 9;
        expect(tempo.addlTAs.impact).toBe(1);
    });
});
