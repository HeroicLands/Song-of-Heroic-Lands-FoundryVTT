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
import { BeingLogic } from "@src/document/actor/logic/BeingLogic";
import { ArmorGearLogic } from "@src/document/item/logic/ArmorGearLogic";
import { resolveInjury } from "@src/entity/body/injury-resolution";
import { IMPACT_ASPECT } from "@src/utils/constants";
import { SohlActor } from "@src/document/actor/foundry/SohlActor";
import { makeActorLogic, makeBodyData, makeItemLogic } from "@tests/mocks/logicHarness";
import { locationData, partData, zoneData } from "@tests/mocks/bodyFixture";

describe("real actor preparation with finalized armour", () => {
    it("aggregates after item finalization and stays stable across full preparation", () => {
        const being = makeActorLogic(BeingLogic, "being", {
            body: makeBodyData({
                structure: {
                    zones: [zoneData("headzone", 1)],
                    parts: [partData("head", "headzone", 15)],
                    locations: [
                        locationData("skull", "head", 10, {
                            protectionBase: { blunt: 0, edged: 0, piercing: 0, fire: 0 },
                        }),
                    ],
                },
            }),
        });
        const actor: any = being.actor;
        const armor = makeItemLogic(
            ArmorGearLogic,
            "armorgear",
            {
                quantity: 1,
                weightBase: 1,
                valueBase: 1,
                isCarried: true,
                isWorn: true,
                qualityBase: 1,
                durabilityBase: 10,
                durabilityValue: 11,
                protectionBase: { blunt: 3, edged: 4, piercing: 2, fire: 0 },
                material: "leather",
                locations: { flexible: ["skull"], rigid: [] },
            },
            { actor },
        );
        const events: string[] = [];
        const item: any = armor.item;
        item.applyActiveEffects = vi.fn(() => {
            events.push("effects");
            armor.quality.add("Quality effect", "EffectQ", 2);
            armor.protection.blunt.add("Protection effect", "EffectAV", 2);
        });
        actor.items.set(item.id, item);
        vi.spyOn(being as any, "_getContext").mockReturnValue({});
        const actorEval = being.evaluate.bind(being),
            actorFinal = being.finalize.bind(being);
        vi.spyOn(being, "evaluate").mockImplementation(() => {
            events.push("actor evaluate");
            actorEval();
            expect(being.body.structure.getLocationByCode("skull")!.armorProtection.blunt).toBe(0);
        });
        vi.spyOn(being, "finalize").mockImplementation(() => {
            events.push("actor finalize");
            actorFinal();
        });
        const itemEval = armor.evaluate.bind(armor),
            itemFinal = armor.finalize.bind(armor);
        vi.spyOn(armor, "evaluate").mockImplementation(() => {
            events.push("item evaluate");
            itemEval();
        });
        vi.spyOn(armor, "finalize").mockImplementation(() => {
            events.push("item finalize");
            itemFinal();
        });
        // The test's Foundry Actor stub has no embedded-document lifecycle;
        // provide its no-op base while invoking SoHL's actual orchestration.
        const prototype = Actor.prototype as any;
        const previous = Object.getOwnPropertyDescriptor(prototype, "prepareEmbeddedDocuments");
        Object.defineProperty(prototype, "prepareEmbeddedDocuments", {
            value() {},
            configurable: true,
        });
        try {
            for (let prep = 0; prep < 2; prep++) {
                events.length = 0;
                SohlActor.prototype.prepareEmbeddedDocuments.call(actor);
                expect(events).toEqual([
                    "effects",
                    "actor evaluate",
                    "item evaluate",
                    "item finalize",
                    "actor finalize",
                ]);
                expect(
                    being.body.structure.getLocationByCode("skull")!.armorProtection,
                ).toMatchObject({ blunt: 6, edged: 5, piercing: 3, fire: 1 });
            }
            armor.data.durabilityValue = 0;
            SohlActor.prototype.prepareEmbeddedDocuments.call(actor);
            expect(being.body.structure.getLocationByCode("skull")!.armorProtection.blunt).toBe(0);
            expect(actor.update).not.toHaveBeenCalled();
            expect(item.update).not.toHaveBeenCalled();
        } finally {
            if (previous) Object.defineProperty(prototype, "prepareEmbeddedDocuments", previous);
            else delete prototype.prepareEmbeddedDocuments;
            vi.restoreAllMocks();
        }
    });
});

describe("rigid armour condition reaches injury resolution", () => {
    it.each([
        [10, null, 3, true],
        [10, 8, 1, true],
        [10, 1, 0, true],
        [10, 0, 0, false],
        [0, 0, 3, true],
    ] as const)(
        "base %s/current %s leaves AV %s and rigid %s",
        (base, current, expectedAV, expectedRigid) => {
            const being = makeActorLogic(BeingLogic, "being", {
                body: makeBodyData({
                    structure: {
                        zones: [zoneData("headzone", 1)],
                        parts: [partData("head", "headzone", 15)],
                        locations: [
                            locationData("skull", "head", 10, {
                                protectionBase: { blunt: 0, edged: 0, piercing: 0, fire: 0 },
                            }),
                        ],
                    },
                }),
            });
            const actor: any = being.actor;
            const helmet = makeItemLogic(
                ArmorGearLogic,
                "armorgear",
                {
                    quantity: 1,
                    weightBase: 1,
                    valueBase: 1,
                    isCarried: true,
                    isWorn: true,
                    qualityBase: 0,
                    durabilityBase: base,
                    durabilityValue: current,
                    protectionBase: { blunt: 3, edged: 3, piercing: 3, fire: 3 },
                    material: "plate",
                    locations: { flexible: [], rigid: ["skull"] },
                },
                { actor },
            );
            const item: any = helmet.item;
            item.applyActiveEffects = vi.fn();
            actor.items.set(item.id, item);
            vi.spyOn(being as any, "_getContext").mockReturnValue({});
            const prototype = Actor.prototype as any;
            const previous = Object.getOwnPropertyDescriptor(prototype, "prepareEmbeddedDocuments");
            Object.defineProperty(prototype, "prepareEmbeddedDocuments", {
                value() {},
                configurable: true,
            });
            try {
                SohlActor.prototype.prepareEmbeddedDocuments.call(actor);
                const location = being.body.structure.getLocationByCode("skull")!;
                expect(location.armorProtection.edged).toBe(expectedAV);
                expect(location.isRigid).toBe(expectedRigid);
                const injury = resolveInjury({
                    body: being.body.structure,
                    location,
                    aspect: IMPACT_ASPECT.EDGED,
                    impact: 3,
                });
                if (!expectedRigid) {
                    expect(injury.armorValue).toBe(0);
                    expect(injury.effectiveImpact).toBe(3);
                    expect(injury.isGlancingBlow).toBe(false);
                    expect(injury.level).toBe(1);
                } else {
                    expect(injury.level).toBe(0);
                }
                expect(actor.update).not.toHaveBeenCalled();
                expect(item.update).not.toHaveBeenCalled();
            } finally {
                if (previous)
                    Object.defineProperty(prototype, "prepareEmbeddedDocuments", previous);
                else delete prototype.prepareEmbeddedDocuments;
                vi.restoreAllMocks();
            }
        },
    );
});
