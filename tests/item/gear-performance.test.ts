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
import { WeaponGearLogic } from "@src/document/item/logic/WeaponGearLogic";
import { ArmorGearLogic } from "@src/document/item/logic/ArmorGearLogic";
import { ProjectileGearLogic } from "@src/document/item/logic/ProjectileGearLogic";
import { ContainerGearLogic } from "@src/document/item/logic/ContainerGearLogic";
import { ConcoctionGearLogic } from "@src/document/item/logic/ConcoctionGearLogic";
import { SkillLogic } from "@src/document/item/logic/SkillLogic";
import { ValueModifier } from "@src/entity/modifier/ValueModifier";
import { defaultFromJSON } from "@src/utils/helpers";
import { makeItemLogic, makeMockActor, makeAttributeStub } from "@tests/mocks/logicHarness";
import {
    collectAttackableStrikeModes,
    collectBlockableStrikeModes,
} from "@src/document/combatant/logic/SohlCombatantLogic";
import { SohlActionContext } from "@src/entity/action/SohlActionContext";
import { SohlSpeaker } from "@src/core/logic/SohlSpeaker";

const mode = {
    type: "melee",
    shortcode: "cut",
    name: "Cut",
    minParts: 1,
    assocSkillCode: "swd",
    lengthBase: 5,
    attack: { spread: 10, modifier: 0 },
    impactBase: { numDice: 2, die: 6, modifier: 3, aspect: "edged" },
    defense: { block: { modifier: 0 }, counterstrike: { modifier: 0 } },
    traits: {},
};
const base = {
    quantity: 1,
    weightBase: 1,
    valueBase: 1,
    isCarried: true,
    qualityBase: 0,
    durabilityBase: 10,
    durabilityValue: null,
};
function weapon(fields: Record<string, unknown> = {}, actor?: any) {
    const logic = makeItemLogic(
        WeaponGearLogic,
        "weapongear",
        { ...base, strikeModes: [mode], ...fields },
        { actor },
    );
    logic.initialize();
    return logic;
}
function armor(fields: Record<string, unknown> = {}) {
    const logic = makeItemLogic(ArmorGearLogic, "armorgear", {
        ...base,
        isWorn: true,
        protectionBase: { blunt: 3, edged: 4, piercing: 2, fire: 0 },
        ...fields,
    });
    logic.initialize();
    return logic;
}
function prepare(logic: any) {
    logic.evaluate();
    logic.finalize();
}
afterEach(() => vi.restoreAllMocks());
describe("weapon condition performance", () => {
    it.each([
        [2, null, 10, 5],
        [-2, null, 10, 1],
        [0, 8, 10, 1],
        [2, 8, 10, 1],
        [-2, 6, 10, -1],
        [5, 0, 0, 8],
    ])("quality %s/current %s/base %s yields impact %s", (quality, current, maximum, expected) => {
        const logic = weapon({
            qualityBase: quality,
            durabilityValue: current,
            durabilityBase: maximum,
        });
        prepare(logic);
        const impact = logic.strikeModes[0].impact;
        expect(impact.effective).toBe(expected);
        expect(impact.numDice).toBe(2);
        expect(impact.die).toBe(6);
        expect(impact.aspectType).toBe("edged");
    });
    it("labels the impact loss as wear in the modifier tooltip", () => {
        const logic = weapon({ durabilityValue: 8 });
        prepare(logic);
        const impact = logic.strikeModes[0].impact;
        expect(impact.get("GearWear")).toMatchObject({
            name: "SOHL.Gear.Condition.wear",
            numValue: -2,
        });
    });
    it("retains an overriding impact effect and a pre-existing disabled reason", () => {
        const logic = weapon({ qualityBase: 9, durabilityValue: 0 });
        const sm = logic.strikeModes[0];
        sm.impact.set("Override", "Override", 19);
        sm.attack.setDisabledByEffect("Existing", "Effect");
        prepare(logic);
        expect(sm.impact.effective).toBe(19);
        expect(sm.attack.disabledByEffect).toBe("Effect");
    });
    it("keeps strength and effects, replaces stable deltas, and responds to condition changes", () => {
        const actor = makeMockActor();
        actor.items.set("str", makeAttributeStub("str", 16));
        const logic = weapon({ qualityBase: 2 }, actor);
        const impact = logic.strikeModes[0].impact;
        impact.add("Test effect", "Effect", 4);
        logic.quality.add("Quality effect", "QualityEffect", 1);
        prepare(logic);
        logic.finalize();
        expect(impact.effective).toBe(13); // listed3 + Strength3 + effect4 + Quality3
        expect(impact.deltas.filter((delta) => delta.abbrev === "GearQual")).toHaveLength(1);
        logic.data.durabilityValue = 11;
        logic.finalize();
        expect(impact.effective).toBe(11); // max13/current11: wear2
        expect(impact.get("Effect")?.numValue).toBe(4);
        logic.initialize();
        prepare(logic);
        expect(logic.strikeModes[0].impact.effective).toBe(7); // listed3 + Strength3 + Q2 - wear1
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it.each(["attack", "block", "counterstrike"] as const)(
        "rejects destroyed weapon direct %s execution",
        async (kind) => {
            const logic = weapon({ durabilityValue: 0 });
            prepare(logic);
            const sm: any = logic.strikeModes[0];
            const modifier = kind === "attack" ? sm.attack : sm.defense[kind];
            const roll = vi.spyOn(modifier, "successTest").mockResolvedValue({} as any);
            const ctx = new SohlActionContext({
                speaker: new SohlSpeaker({ alias: "Tester" }),
                scope: { strikeModeId: "cut" },
            });
            expect(await logic[`${kind}Test`](ctx)).toBe(false);
            expect(roll).not.toHaveBeenCalled();
            expect(modifier.disabled).toBeTruthy();
        },
    );
    it("removes destroyed weapons from assisted choices while preserving combat techniques", async () => {
        const actor = makeMockActor();
        const broken = weapon({ durabilityValue: 0 }, actor);
        prepare(broken);
        actor.items.set("broken", broken.item);
        const technique = makeItemLogic(
            SkillLogic,
            "skill",
            { subType: "combattechnique", masteryLevelBase: 40, strikeMode: mode },
            { actor },
        );
        technique.initialize();
        prepare(technique);
        actor.items.set("tech", technique.item);
        const attacks = collectAttackableStrikeModes(actor.logic, 0);
        const blocks = collectBlockableStrikeModes(actor.logic);
        expect(attacks).not.toContain(broken.strikeModes[0]);
        expect(blocks).not.toContain(broken.strikeModes[0]);
        expect(attacks).toContain(technique.strikeMode);
        expect(blocks).toContain(technique.strikeMode);
        for (const kind of ["attack", "block", "counterstrike"] as const) {
            const sm: any = technique.strikeMode;
            const modifier = kind === "attack" ? sm.attack : sm.defense[kind];
            vi.spyOn(modifier, "successTest").mockResolvedValue({} as any);
            const ctx = new SohlActionContext({ speaker: new SohlSpeaker({ alias: "Tester" }) });
            expect(await technique[`${kind}Test`](ctx)).toEqual({});
        }
        broken.data.durabilityValue = null;
        broken.finalize();
        expect(collectAttackableStrikeModes(actor.logic, 0)).toContain(broken.strikeModes[0]);
    });
});
describe("armor condition performance", () => {
    it.each([
        [2, null, [5, 6, 4, 2]],
        [-5, null, [0, 0, 0, 0]],
        [2, 8, [1, 2, 0, 0]],
        [0, 0, [0, 0, 0, 0]],
    ])(
        "quality %s/current %s adjusts every aspect without negative armor",
        (quality, current, expected) => {
            const logic = armor({ qualityBase: quality, durabilityValue: current });
            prepare(logic);
            expect(Object.values(logic.protection).map((value) => value.effective)).toEqual(
                expected,
            );
            for (const value of Object.values(logic.protection))
                expect(value).toBeInstanceOf(ValueModifier);
        },
    );
    it("labels every protection loss as wear", () => {
        const logic = armor({ durabilityValue: 8 });
        prepare(logic);
        for (const protection of Object.values(logic.protection))
            expect(protection.get("GearWear")).toMatchObject({
                name: "SOHL.Gear.Condition.wear",
                numValue: -2,
            });
    });
    it("keeps intrinsic Quality but no wear on untracked armor", () => {
        const logic = armor({ durabilityBase: 0, durabilityValue: 0, qualityBase: 2 });
        prepare(logic);
        expect(logic.protection.blunt.effective).toBe(5);
        expect(logic.isDestroyed).toBe(false);
    });
    it("preserves effects and identity through repeated preparation and condition changes", () => {
        const logic = armor({ qualityBase: 1 });
        const protection = logic.protection.blunt;
        protection.add("Effect", "Effect", 2);
        logic.quality.add("Quality effect", "EffectQ", 2);
        prepare(logic);
        logic.finalize();
        expect(logic.protection.blunt).toBe(protection);
        expect(protection.effective).toBe(8);
        expect(protection.deltas.filter((delta) => delta.abbrev === "GearQual")).toHaveLength(1);
        logic.data.durabilityValue = 11;
        logic.finalize();
        expect(protection.effective).toBe(6);
        logic.data.durabilityValue = 0;
        logic.finalize();
        expect(protection.effective).toBe(0);
        expect(protection.get("Effect")?.numValue).toBe(2);
        logic.initialize();
        prepare(logic);
        expect(logic.protection.blunt.effective).toBe(0);
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it("bounds final effect overrides and survives cloning and serialization", () => {
        const logic = armor();
        const protection = logic.protection.blunt;
        protection.set("Override", "Override", -20);
        prepare(logic);
        expect(protection.effective).toBe(0);
        const revived = defaultFromJSON(protection.toJSON(), { parent: logic }) as ValueModifier;
        expect(revived).toBeInstanceOf(ValueModifier);
        expect(revived.effective).toBe(0);
        expect(protection.clone(logic).effective).toBe(0);
        const destroyed = armor({ durabilityValue: 0 });
        destroyed.protection.blunt.set("Override", "Override", 50);
        prepare(destroyed);
        expect(destroyed.protection.blunt.effective).toBe(0);
        const ceiling = armor();
        ceiling.protection.blunt.ceiling("Ceiling", "Ceiling", -3);
        prepare(ceiling);
        expect(ceiling.protection.blunt.effective).toBe(0);
        const disabled = armor();
        disabled.protection.blunt.setDisabledByEffect("Disabled", "Effect");
        prepare(disabled);
        expect(disabled.protection.blunt.effective).toBe(0);
        expect(disabled.protection.blunt.disabledByEffect).toBe("Effect");
    });
});
describe("other gear performance boundaries", () => {
    it.each([null, 3, 0])(
        "leaves projectile impact, capacity and concoction potency unchanged at current %s",
        (current) => {
            const projectile = makeItemLogic(ProjectileGearLogic, "projectilegear", {
                ...base,
                qualityBase: 8,
                durabilityValue: current,
                impactBase: { numDice: 1, die: 6, modifier: 2, aspect: "piercing" },
            });
            const container = makeItemLogic(ContainerGearLogic, "containergear", {
                ...base,
                qualityBase: 8,
                durabilityValue: current,
                maxCapacityBase: 40,
            });
            const concoction = makeItemLogic(ConcoctionGearLogic, "concoctiongear", {
                ...base,
                qualityBase: 8,
                durabilityValue: current,
                potency: "strong",
                strength: 7,
            });
            for (const logic of [projectile, container, concoction]) {
                logic.initialize();
                prepare(logic);
                expect(logic.item.update).not.toHaveBeenCalled();
            }
            expect(projectile.data.impactBase).toEqual({
                numDice: 1,
                die: 6,
                modifier: 2,
                aspect: "piercing",
            });
            expect(container.maxCapacity.effective).toBe(40);
            expect(concoction.data.potency).toBe("strong");
            expect(concoction.data.strength).toBe(7);
        },
    );
});
