/*
 * This file is part of the Song of Heroic Lands (SoHL) system for Foundry VTT.
 * Copyright (c) 2024-2026 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { describe, it, expect } from "vitest";
import {
    prepareStrengthTrial,
    answerStrengthTrial,
    isGrabOrHoldTechnique,
    isGrabOrHoldMode,
    strengthTrialTechnique,
    type PendingStrengthTrial,
    type StrengthTrialChoice,
} from "@src/entity/strikemode/strengthTrialOffer";
import { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import { IMPACT_ASPECT } from "@src/utils/constants";
const mode = Object.create(StrikeModeBase.prototype) as StrikeModeBase;
mode.traits = {};
(mode as { impact: unknown }).impact = { aspectType: IMPACT_ASPECT.BLUNT };
mode.aspect = IMPACT_ASPECT.BLUNT;
const available = {
    partCodes: ["left", "right"],
    offSidePartCodes: ["left"],
    impactTacticalAdvantages: 2,
};
const choice: StrengthTrialChoice = {
    partCodes: ["right"],
    impactTacticalAdvantages: 0,
};
describe("Owner-selected Strength Trial", () => {
    it("spends no Impact TA unless the owner chose a count", () => {
        expect(prepareStrengthTrial(mode, choice, available).map((d) => d.value)).toEqual([-2]);
    });
    it("uses the mode TA value and stacks one-hand/off-hand trial costs", () => {
        expect(
            prepareStrengthTrial(
                mode,
                { ...choice, partCodes: ["left"], impactTacticalAdvantages: 2 },
                available,
            ).map((d) => d.value),
        ).toEqual([6, -2, -3]);
    });
    it("committing both hands removes both grip costs", () => {
        expect(
            prepareStrengthTrial(mode, { ...choice, partCodes: ["left", "right"] }, available),
        ).toEqual([]);
    });
    it.each(
        [[], ["left", "left"], ["occupied"], ["left", "right", "third"]].map((partCodes) => ({
            partCodes,
        })),
    )("rejects unavailable or duplicate hand choices: %j", ({ partCodes }) => {
        expect(() => prepareStrengthTrial(mode, { ...choice, partCodes }, available)).toThrow(
            RangeError,
        );
    });
    it.each([-1, 0.5, 3, NaN])(
        "rejects invalid or excessive TA spend: %s",
        (impactTacticalAdvantages) => {
            expect(() =>
                prepareStrengthTrial(mode, { ...choice, impactTacticalAdvantages }, available),
            ).toThrow(RangeError);
        },
    );
    it("revalidates a hand that became occupied after the card was posted", () => {
        expect(() =>
            prepareStrengthTrial(mode, choice, { ...available, partCodes: ["left"] }),
        ).toThrow(RangeError);
    });
});

const pending: PendingStrengthTrial = {
    id: "trial1",
    initiatorUuid: "Actor.initiator",
    targetUuid: "Actor.target",
    targetPartCode: "rarmpart",
    technique: "hold",
    choice,
    initiator: {
        die: 4,
        strength: 10,
        modifiers: [{ name: "one hand", abbrev: "OneHnd", value: -2 }],
    },
    status: "awaiting-target",
};
describe("Addressed trial response", () => {
    it("the initiator must win: a tied or lost trial has no effect", () => {
        const tie = answerStrengthTrial(pending, {
            targetUuid: pending.targetUuid,
            die: 2,
            strength: 10,
        });
        expect(tie.outcome).toMatchObject({ initiatorWins: false, margin: 0 });
        const loss = answerStrengthTrial(pending, {
            targetUuid: pending.targetUuid,
            die: 3,
            strength: 10,
        });
        expect(loss.outcome.initiatorWins).toBe(false);
    });
    it("only the addressed target can answer", () => {
        expect(() =>
            answerStrengthTrial(pending, { targetUuid: "Actor.bystander", die: 1, strength: 1 }),
        ).toThrow();
    });
    it("an answered trial cannot be answered again", () => {
        const settled = answerStrengthTrial(pending, {
            targetUuid: pending.targetUuid,
            die: 1,
            strength: 10,
        });
        expect(settled.outcome.initiatorWins).toBe(true);
        expect(() =>
            answerStrengthTrial(settled, { targetUuid: pending.targetUuid, die: 1, strength: 10 }),
        ).toThrow();
    });
    it.each([0, 7, 1.5, NaN])("rejects a forged d6 value: %s", (die) => {
        expect(() =>
            answerStrengthTrial(pending, { targetUuid: pending.targetUuid, die, strength: 10 }),
        ).toThrow();
    });
});

describe("isGrabOrHoldTechnique", () => {
    const technique = { data: { kind: "skill" } };
    const weapon = { data: { kind: "weapongear" } };
    const of = (parent: unknown, traits: Record<string, unknown>, weaponCategory?: string) =>
        ({ parent, traits, weaponCategory }) as never;

    it.each([
        ["a take trait", of(technique, { take: true })],
        ["a hold trait", of(technique, { hold: true })],
        ["the grab category", of(technique, {}, "grab")],
        ["the hold category", of(technique, {}, "hold")],
    ])("recognizes a technique by %s, whatever its shortcode", (_label, mode) => {
        expect(isGrabOrHoldTechnique(mode)).toBe(true);
    });

    it("never recognizes a weapon mode that takes or holds", () => {
        expect(isGrabOrHoldTechnique(of(weapon, { hold: true }, "hold"))).toBe(false);
    });

    it("rejects a technique with neither trait nor category, and an absent mode", () => {
        expect(isGrabOrHoldTechnique(of(technique, {}, "punch"))).toBe(false);
        expect(isGrabOrHoldTechnique(undefined)).toBe(false);
    });
});

describe("isGrabOrHoldMode", () => {
    const melee = (shortcode: string, traits: Record<string, unknown>, weaponCategory?: string) =>
        ({ isMelee: true, shortcode, traits, weaponCategory }) as never;

    it("recognizes a Grab whose shortcode the editor cleared, by its take trait", () => {
        expect(isGrabOrHoldMode(melee("Item.k3Xp", { strRoll: true, take: true }))).toBe(true);
    });

    it("recognizes a Hold whose shortcode the editor cleared, by its hold trait", () => {
        expect(isGrabOrHoldMode(melee("Item.k3Xp", { strRoll: true, hold: true }))).toBe(true);
    });

    it("recognizes a mode by its grab or hold weapon category", () => {
        expect(isGrabOrHoldMode(melee("Item.k3Xp", { strRoll: true }, "grab"))).toBe(true);
        expect(isGrabOrHoldMode(melee("Item.k3Xp", { strRoll: true }, "hold"))).toBe(true);
    });

    it("never recognizes a mode by its shortcode alone", () => {
        expect(isGrabOrHoldMode(melee("grab", { strRoll: true }))).toBe(false);
    });

    it("excludes Press and Trip, which share the Strength Trial", () => {
        expect(isGrabOrHoldMode(melee("press", { strRoll: true }, "press"))).toBe(false);
        expect(isGrabOrHoldMode(melee("trip", { strRoll: true }, "trip"))).toBe(false);
    });
});

describe("strengthTrialTechnique", () => {
    const of = (traits: Record<string, unknown>, weaponCategory?: string) =>
        ({ traits, weaponCategory }) as never;

    it("a Grab's take trait settles as a Grab", () => {
        expect(strengthTrialTechnique(of({ take: true }))).toBe("grab");
    });

    it("a Hold's hold trait settles as a Hold, even beside a take trait", () => {
        expect(strengthTrialTechnique(of({ hold: true }))).toBe("hold");
        expect(strengthTrialTechnique(of({ hold: true, take: true }))).toBe("hold");
    });

    it("an entangling weapon's hold trait settles as a Hold", () => {
        expect(strengthTrialTechnique(of({ hold: true, take: false }, "whip"))).toBe("hold");
    });

    it("a mode with neither trait is read by its grab or hold category", () => {
        expect(strengthTrialTechnique(of({}, "grab"))).toBe("grab");
        expect(strengthTrialTechnique(of({}, "hold"))).toBe("hold");
    });

    it("a mode that neither takes nor holds has no technique", () => {
        expect(strengthTrialTechnique(of({ strRoll: true }, "press"))).toBeUndefined();
        expect(strengthTrialTechnique(undefined)).toBeUndefined();
    });
});
