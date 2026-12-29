// This file is part of HeroicLands.
// Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, it, expect } from "vitest";
import { ProjectileGearLogic } from "@src/document/item/logic/ProjectileGearLogic";
import { IMPACT_ASPECT, ITEM_KIND, PROJECTILEGEAR_SUBTYPE } from "@src/utils/constants";
import { makeItemLogic } from "@tests/mocks/logicHarness";

/**
 * Shared gear behavior is covered in Gear.test.ts; ProjectileGearLogic adds
 * only the impact modifier on top of GearLogic, so these tests cover
 * construction, the lifecycle, and the impact built from impactBase.
 */
function projectileFields(overrides: Record<string, unknown> = {}) {
    return {
        quantity: 20,
        weightBase: 0.1,
        valueBase: 1,
        isCarried: true,
        qualityBase: 9,
        durabilityBase: 4,
        sharedWithCohortIds: [] as string[],
        containerId: null as string | null,
        subType: PROJECTILEGEAR_SUBTYPE.ARROW,
        impactBase: {
            overrideDice: false,
            overrideModifier: false,
            numDice: 1,
            die: 6,
            modifier: 1,
            aspect: IMPACT_ASPECT.PIERCING,
        },
        ...overrides,
    };
}

function makeProjectile(
    overrides: Record<string, unknown> = {},
    opts: Record<string, unknown> = {},
) {
    return makeItemLogic(
        ProjectileGearLogic,
        ITEM_KIND.PROJECTILEGEAR,
        projectileFields(overrides),
        opts,
    );
}

describe("ProjectileGearLogic", () => {
    describe("construction", () => {
        it("constructs against a plain-object ProjectileGearData (no Foundry)", () => {
            const logic = makeProjectile();
            expect(logic).toBeInstanceOf(ProjectileGearLogic);
            expect(logic.data.kind).toBe(ITEM_KIND.PROJECTILEGEAR);
        });

        it("inherits the gear intrinsic actions (no projectile-specific ones)", () => {
            const logic = makeProjectile();
            expect(logic.actions.has("toggleCarried")).toBe(true);
            expect(logic.actions.has("editDocument")).toBe(true);
        });
    });

    describe("lifecycle", () => {
        it("initialize / evaluate / finalize - run without error", () => {
            const logic = makeProjectile();
            expect(() => {
                logic.initialize();
                logic.evaluate();
                logic.finalize();
            }).not.toThrow();
        });

        it("exposes the persisted subType and impactBase via data", () => {
            const logic = makeProjectile();
            logic.initialize();
            expect(logic.data.subType).toBe(PROJECTILEGEAR_SUBTYPE.ARROW);
            expect(logic.data.impactBase.aspect).toBe(IMPACT_ASPECT.PIERCING);
            expect(logic.data.impactBase.numDice).toBe(1);
        });

        it("initialize - builds the impact ImpactModifier from impactBase", () => {
            const logic = makeProjectile();
            logic.initialize();
            logic.evaluate();
            logic.finalize();
            expect(logic.impact).toBeDefined();
            expect(logic.impact.numDice).toBe(1);
            expect(logic.impact.die).toBe(6);
            expect(logic.impact.effective).toBe(1);
            expect(logic.impact.aspectType).toBe(IMPACT_ASPECT.PIERCING);
            expect(logic.impact.diceFormula).toBe("d6+1");
        });

        it("initialize - seeds a zero modifier when the projectile supplies none", () => {
            const logic = makeProjectile({
                impactBase: {
                    numDice: null,
                    die: null,
                    modifier: null,
                    aspect: IMPACT_ASPECT.BLUNT,
                },
            });
            logic.initialize();
            expect(logic.impact.effective).toBe(0);
            expect(logic.impact.aspectType).toBe(IMPACT_ASPECT.BLUNT);
        });

        it("quality does not modify the impact", () => {
            const logic = makeProjectile({ qualityBase: 20 });
            logic.initialize();
            logic.evaluate();
            logic.finalize();
            expect(logic.impact.effective).toBe(1);
        });
    });
});

describe("ProjectileGearDataModel", () => {
    // The DataModel is Foundry-layer (implements ProjectileGearData via
    // Foundry's schema system); its schema is exercised in Foundry
    // integration, not in unit tests.
    describe("defineSchema", () => {
        it.todo("includes GearDataModel base schema fields");
        it.todo("defines subType with ProjectileGearSubTypes choices");
        it.todo(
            "defines impactBase with overrideDice/overrideModifier/numDice/die/modifier/aspect",
        );
    });
});
