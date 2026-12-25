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

/**
 * Missing references at run time. Content is written by people over time, so
 * a code, shortcode or UUID can name something that is not there. For every
 * path below, the document still loads, prepares its data and renders; the
 * part that depends on the target is skipped or marked unavailable; and
 * exactly one warning names the missing reference.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Helpers from "@src/core/FoundryHelpers";
import {
    MISSING_REFERENCE_KIND,
    MissingReferenceError,
    clearMissingReferenceWarnings,
    warnMissingReference,
} from "@src/utils/missing-reference";
import { SkillLogic } from "@src/document/item/logic/SkillLogic";
import { WeaponGearLogic } from "@src/document/item/logic/WeaponGearLogic";
import { MysteryLogic } from "@src/document/item/logic/MysteryLogic";
import { CohortLogic } from "@src/document/actor/logic/CohortLogic";
import { resolveAssocSkill } from "@src/document/item/logic/resolveAssocSkill";
import { resolveAssocAffiliation } from "@src/document/item/logic/resolveAssocAffiliation";
import { commonSkillRows } from "@src/document/item/logic/common-skill-references";
import { resolveDescriptionHtml } from "@src/document/item/logic/SohlItemBaseLogic";
import { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import { AttackResult } from "@src/entity/result/AttackResult";
import { DefendResult } from "@src/entity/result/DefendResult";
import { dispatchChatCardAction } from "@src/document/chat/chat-card-dispatch";
import { editAction } from "@src/core/foundry/sheet-actions";
import { buildSkillGroups } from "@src/document/actor/logic/being-sheet-view";
import { IMPACT_ASPECT, ITEM_KIND, KIND_KEY } from "@src/utils/constants";
import {
    makeActorLogic,
    makeAttributeStub,
    makeCombatantLogic,
    makeItemLogic,
    makeMockActor,
    makeMockSpeaker,
} from "@tests/mocks/logicHarness";
import { renderTemplateReal } from "@tests/mocks/hbs-helpers";

/** The warnings logged through either logger channel, as `[message, data]`. */
function missingWarnings(): { ref: string; kind: string; owner: string }[] {
    const calls = [
        ...vi.mocked(sohl.log.warn).mock.calls,
        ...vi.mocked(sohl.log.uiWarn).mock.calls,
    ] as [string, Record<string, string>?][];
    return calls
        .filter(([message]) => String(message).startsWith("SOHL.MissingReference."))
        .map(([, data]) => ({
            ref: data?.ref ?? "",
            kind: data?.kind ?? "",
            owner: data?.owner ?? "",
        }));
}

/** The references named by the missing-reference warnings, in order. */
function warnedRefs(): string[] {
    return missingWarnings().map((w) => w.ref);
}

beforeEach(() => {
    clearMissingReferenceWarnings();
    vi.spyOn(sohl.log, "warn");
    vi.spyOn(sohl.log, "uiWarn");
});

afterEach(() => {
    vi.restoreAllMocks();
});

function skillFields(overrides: Record<string, unknown> = {}) {
    return {
        subType: "social",
        skillBaseFormula: "",
        masteryLevelBase: 30,
        improveFlag: false,
        combatCategory: "none",
        parentSkillCode: null,
        adoptParentMasteryLevel: false,
        initSkillMult: 1,
        ...overrides,
    };
}

function weaponFields(overrides: Record<string, unknown> = {}) {
    return {
        quantity: 1,
        weightBase: 4,
        valueBase: 120,
        isCarried: true,
        qualityBase: 10,
        durabilityBase: 14,
        sharedWithCohortIds: [] as string[],
        containerId: null as string | null,
        encumbranceBase: 2,
        heftBase: 5,
        strikeModes: [] as Record<string, unknown>[],
        ...overrides,
    };
}

function meleeModeData(overrides: Record<string, unknown> = {}) {
    return {
        type: "melee",
        shortcode: "cut",
        name: "Cut",
        minParts: 1,
        assocSkillCode: "swd",
        lengthBase: 4,
        attack: { disabled: false, spread: 10, modifier: 5 },
        impactBase: { numDice: 1, die: 10, modifier: 5, aspect: IMPACT_ASPECT.EDGED },
        traits: {},
        defense: { block: {}, counterstrike: {} },
        ...overrides,
    };
}

/** Run one full data preparation over each logic, as the actor does. */
function prepare(...logics: { initialize(): void; evaluate(): void; finalize(): void }[]) {
    for (const l of logics) l.initialize();
    for (const l of logics) l.evaluate();
    for (const l of logics) l.finalize();
}

describe("warnMissingReference", () => {
    it("warns once per owner, kind and reference", () => {
        expect(warnMissingReference(MISSING_REFERENCE_KIND.SKILL, "swd", "Sword")).toBe(true);
        expect(warnMissingReference(MISSING_REFERENCE_KIND.SKILL, "swd", "Sword")).toBe(false);
        expect(warnMissingReference(MISSING_REFERENCE_KIND.SKILL, "swd", "Axe")).toBe(true);
        expect(warnedRefs()).toEqual(["swd", "swd"]);
        expect(sohl.log.uiWarn).not.toHaveBeenCalled();
    });

    it("shows a notification when asked to", () => {
        warnMissingReference(MISSING_REFERENCE_KIND.MACRO, "Macro.gone", undefined, {
            notify: true,
        });
        expect(sohl.log.uiWarn).toHaveBeenCalledTimes(1);
        expect(sohl.log.uiWarn).toHaveBeenCalledWith(
            "SOHL.MissingReference.warningNoOwner",
            expect.objectContaining({ ref: "Macro.gone" }),
        );
    });

    it("warns again after the record is cleared", () => {
        warnMissingReference(MISSING_REFERENCE_KIND.ACTOR, "gone");
        clearMissingReferenceWarnings();
        warnMissingReference(MISSING_REFERENCE_KIND.ACTOR, "gone");
        expect(warnedRefs()).toEqual(["gone", "gone"]);
    });
});

describe("Skill Base formula naming an attribute the actor lacks", () => {
    function skillOn(actor: any, formula: string, masteryLevelBase: number | null = null) {
        return makeItemLogic(
            SkillLogic,
            ITEM_KIND.SKILL,
            skillFields({ skillBaseFormula: formula, masteryLevelBase }),
            { name: "Climbing", actor, shortcode: "clm" },
        );
    }

    it("marks the Skill Base unavailable instead of reading the attribute as 0", () => {
        const actor = makeMockActor();
        actor.items.set("str1", makeAttributeStub("str", 60));
        const skill = skillOn(actor, "sb(attr.str, attr.dex)");
        expect(() => prepare(skill)).not.toThrow();
        expect(skill.skillBaseValid).toBe(false);
        expect(skill.skillBase).toBe(0);
        expect(skill.skillBaseError).toContain("dex");
        // The opening mastery level does not derive from a partial Skill Base.
        expect(skill.masteryLevel.base).toBe(0);
        expect(missingWarnings()).toEqual([
            {
                ref: "dex",
                kind: "SOHL.MissingReference.Kind.attribute",
                owner: "Climbing",
            },
        ]);
    });

    it("warns once across repeated data preparation", () => {
        const actor = makeMockActor();
        const skill = skillOn(actor, "sb(attr.str)");
        prepare(skill);
        prepare(skill);
        expect(warnedRefs()).toEqual(["str"]);
    });

    it("keeps a stored mastery level, which the user can still roll against", () => {
        const actor = makeMockActor();
        const skill = skillOn(actor, "sb(attr.str)", 45);
        prepare(skill);
        expect(skill.masteryLevel.base).toBe(45);
        expect(skill.masteryLevel.disabled).toBe("");
    });

    it("does not warn off an actor", () => {
        const skill = makeItemLogic(
            SkillLogic,
            ITEM_KIND.SKILL,
            skillFields({ skillBaseFormula: "sb(attr.str)" }),
            { name: "World Skill" },
        );
        prepare(skill);
        expect(skill.skillBaseValid).toBe(true);
        expect(warnedRefs()).toEqual([]);
    });
});

describe("parent skill missing from the actor", () => {
    it("keeps the skill's own base and warns once", () => {
        const actor = makeMockActor();
        const skill = makeItemLogic(
            SkillLogic,
            ITEM_KIND.SKILL,
            skillFields({ parentSkillCode: "lang", masteryLevelBase: 30 }),
            { name: "Harnic", actor },
        );
        prepare(skill);
        prepare(skill);
        expect(skill.parentSkill).toBeNull();
        expect(skill.masteryLevel.base).toBe(30);
        expect(skill.masteryLevel.disabled).toBe("");
        expect(warnedRefs()).toEqual(["lang"]);
    });

    it("marks an adopting skill's mastery level unavailable", () => {
        const actor = makeMockActor();
        const skill = makeItemLogic(
            SkillLogic,
            ITEM_KIND.SKILL,
            skillFields({
                parentSkillCode: "lang",
                adoptParentMasteryLevel: true,
                masteryLevelBase: 30,
            }),
            { name: "Harnic", actor },
        );
        expect(() => prepare(skill)).not.toThrow();
        expect(skill.masteryLevel.disabled).toBe("SOHL.MasteryLevel.ParentSkillMissing");
        expect(warnedRefs()).toEqual(["lang"]);
    });
});

describe("associated skill and affiliation codes", () => {
    it("warns for an owner and stays silent for a presence check", () => {
        const actor = makeMockActor();
        expect(resolveAssocSkill(actor.logic, "swd")).toBeUndefined();
        expect(warnedRefs()).toEqual([]);
        expect(resolveAssocSkill(actor.logic, "swd", "Broadsword")).toBeUndefined();
        expect(resolveAssocAffiliation(actor.logic, "larani", "Blessing")).toBeUndefined();
        expect(warnedRefs()).toEqual(["swd", "larani"]);
    });

    it("prepares a weapon whose strike mode names an absent skill", () => {
        const actor = makeMockActor();
        const weapon = makeItemLogic(
            WeaponGearLogic,
            ITEM_KIND.WEAPONGEAR,
            weaponFields({ strikeModes: [meleeModeData({ assocSkillCode: "swd" })] }),
            { name: "Broadsword", actor },
        );
        expect(() => prepare(weapon)).not.toThrow();
        expect(() => prepare(weapon)).not.toThrow();
        expect(warnedRefs()).toEqual(["swd"]);
    });

    it("prepares a mystery whose skill and affiliation are absent", () => {
        const actor = makeMockActor();
        actor.itemTypes = { skill: [], affiliation: [] };
        const mystery = makeItemLogic(
            MysteryLogic,
            ITEM_KIND.MYSTERY,
            {
                levelBase: 0,
                charges: { value: 0, max: 0 },
                assocSkillCode: "ritual",
                assocAffiliationCode: "larani",
            },
            { name: "Blessing", actor },
        );
        expect(() => prepare(mystery)).not.toThrow();
        expect(mystery.assocSkill).toBeUndefined();
        expect(mystery.affiliation).toBeUndefined();
        expect(warnedRefs()).toEqual(["ritual", "larani"]);
    });
});

describe("gear references inside the actor", () => {
    it("leaves an item with a missing container loose and warns once", () => {
        const actor = makeMockActor();
        const weapon = makeItemLogic(
            WeaponGearLogic,
            ITEM_KIND.WEAPONGEAR,
            weaponFields({ containerId: "pack000000000000" }),
            { name: "Dagger", actor },
        );
        prepare(weapon);
        prepare(weapon);
        expect(weapon.containedIn).toBeUndefined();
        expect(warnedRefs()).toEqual(["pack000000000000"]);
    });

    it("drops a cohort the gear is shared with when it is missing", () => {
        const actor = makeMockActor();
        const weapon = makeItemLogic(
            WeaponGearLogic,
            ITEM_KIND.WEAPONGEAR,
            weaponFields({ sharedWithCohortIds: ["lost-band"] }),
            { name: "Dagger", actor },
        );
        prepare(weapon);
        expect(weapon.sharedWithCohorts).toEqual([]);
        expect(warnedRefs()).toEqual(["lost-band"]);
    });
});

describe("cohort members and leader", () => {
    function cohort() {
        return makeActorLogic(
            CohortLogic,
            "cohort",
            {
                members: [
                    { shortcodeOrUuid: "departed", role: "member" },
                    { shortcodeOrUuid: "Actor.gone", role: "member" },
                ],
                leaderCode: "never-a-member",
            },
            { name: "Band" },
        );
    }

    it("lists unresolved members by handle and warns once for each", () => {
        const logic = cohort();
        const rows = logic.memberRows;
        expect(logic.memberRows).toHaveLength(2);
        expect(logic.memberLogics).toEqual([]);
        expect(rows.every((r) => !r.isResolved)).toBe(true);
        expect(rows.map((r) => r.name)).toEqual(["departed", "Actor.gone"]);
        expect(logic.leaderCode).toBeNull();
        expect(logic.leaderCode).toBeNull();
        expect(warnedRefs().sort()).toEqual(["Actor.gone", "departed", "never-a-member"]);
    });

    it("renders the Members tab with each unresolved member flagged", () => {
        const logic = cohort();
        const html = renderTemplateReal("systems/sohl/templates/actor/cohort/members.hbs", {
            members: logic.memberRows,
        });
        expect(html).toContain("departed");
        expect(html).toContain("Actor.gone");
        expect(html.match(/member-missing/g)?.length).toBeGreaterThanOrEqual(2);
    });
});

describe("strike-mode pointers on chat cards", () => {
    it("yields undefined and warns once when the item is gone", () => {
        const pointer = { itemUuid: "Actor.a.Item.gone", smId: "cut" };
        expect(StrikeModeBase.fromPointerData(pointer)).toBeUndefined();
        expect(StrikeModeBase.fromPointerData(pointer)).toBeUndefined();
        expect(warnedRefs()).toEqual(["Actor.a.Item.gone"]);
    });

    it("yields undefined and warns once when the strike mode is gone", () => {
        vi.spyOn(Helpers, "fvttLogicFromUuidSync").mockReturnValue({
            kind: ITEM_KIND.WEAPONGEAR,
            uuid: "Actor.a.Item.sword",
            name: "Sword",
            strikeModes: [],
        } as any);
        expect(
            StrikeModeBase.fromPointerData({ itemUuid: "Actor.a.Item.sword", smId: "cut" }),
        ).toBeUndefined();
        expect(missingWarnings()).toEqual([
            { ref: "cut", kind: "SOHL.MissingReference.Kind.strikeMode", owner: "Sword" },
        ]);
    });
});

describe("combat results revived from a card after the combatant is gone", () => {
    it("AttackResult and DefendResult report the combatant as a missing reference", () => {
        const parent = makeCombatantLogic({ actor: makeMockActor() });
        const mode = { itemUuid: "Actor.a.Item.sword", smId: "cut" };
        expect(
            () => new AttackResult({ mode, combatantUuid: "Combatant.gone" } as any, { parent }),
        ).toThrow(MissingReferenceError);
        expect(
            () => new DefendResult({ combatantUuid: "Combatant.gone" } as any, { parent }),
        ).toThrow(MissingReferenceError);
    });

    it("a card click shows one warning and does nothing else", async () => {
        const run = vi.fn();
        const logic: any = {
            uuid: "Actor.defender",
            name: "Defender",
            speaker: makeMockSpeaker(),
            actorLogic: makeMockActor().logic,
            actions: new Map([["defend", { data: {}, execute: run }]]),
        };
        const scope = {
            attackResult: {
                [KIND_KEY]: "AttackResult",
                mode: { itemUuid: "Actor.a.Item.sword", smId: "cut" },
                combatantUuid: "Combatant.gone",
            },
        };
        const btn: any = {
            dataset: { action: "defend", scope: JSON.stringify(scope) },
            textContent: "Defend",
        };
        await expect(dispatchChatCardAction(logic, btn)).resolves.toBeUndefined();
        expect(run).not.toHaveBeenCalled();
        expect(sohl.log.uiWarn).toHaveBeenCalledTimes(1);
        expect(missingWarnings()).toContainEqual({
            ref: "Combatant.gone",
            kind: "SOHL.MissingReference.Kind.combatant",
            owner: "Defender",
        });
    });

    it("other errors still surface", async () => {
        const logic: any = {
            uuid: "Actor.x",
            name: "X",
            speaker: makeMockSpeaker(),
            actions: new Map([
                [
                    "boom",
                    {
                        data: {},
                        execute: () => {
                            throw new Error("boom");
                        },
                    },
                ],
            ]),
        };
        const btn: any = { dataset: { action: "boom" }, textContent: "Boom" };
        await expect(dispatchChatCardAction(logic, btn)).rejects.toThrow("boom");
    });
});

describe("document UUIDs", () => {
    it("lists a missing common skill by its UUID and warns once", async () => {
        const rows = await commonSkillRows(["Compendium.gone.skills.Item.x"]);
        await commonSkillRows(["Compendium.gone.skills.Item.x"]);
        expect(rows).toEqual([
            {
                uuid: "Compendium.gone.skills.Item.x",
                label: "Compendium.gone.skills.Item.x",
                unavailable: true,
            },
        ]);
        expect(warnedRefs()).toEqual(["Compendium.gone.skills.Item.x"]);
    });

    it("renders a description pointer to a missing page as its own link", async () => {
        const html = "<p>@UUID[JournalEntry.gone.JournalEntryPage.p]{Rules}</p>";
        const out = await resolveDescriptionHtml(html);
        expect(out).toContain("JournalEntry.gone.JournalEntryPage.p");
        expect(warnedRefs()).toEqual(["JournalEntry.gone.JournalEntryPage.p"]);
    });

    it("editing a custom action whose macro is gone shows one notice", async () => {
        const render = vi.spyOn(Helpers, "fvttRenderSheet");
        const doc: any = {
            uuid: "Item.owner",
            name: "Owner",
            logic: {
                actions: new Map([["act", { data: { shortcode: "act", executor: "Macro.gone" } }]]),
            },
        };
        const target: any = {
            closest: (sel: string) =>
                sel === "[data-action-name]" ? { getAttribute: () => "act" } : null,
        };
        await expect(editAction(doc, target)).resolves.toBeUndefined();
        expect(render).not.toHaveBeenCalled();
        expect(sohl.log.uiWarn).toHaveBeenCalledTimes(1);
        expect(warnedRefs()).toEqual(["Macro.gone"]);
    });
});

describe("worst case: every reference an actor carries points at nothing", () => {
    function brokenActor() {
        const actor = makeMockActor({ name: "Orphan" });
        actor.itemTypes = { skill: [], affiliation: [] };
        const skill = makeItemLogic(
            SkillLogic,
            ITEM_KIND.SKILL,
            skillFields({
                skillBaseFormula: "sb(attr.str, attr.dex)",
                masteryLevelBase: null,
                parentSkillCode: "lang",
                adoptParentMasteryLevel: true,
            }),
            { name: "Harnic", actor, shortcode: "hrn", id: "skill00000000001" },
        );
        const technique = makeItemLogic(
            SkillLogic,
            ITEM_KIND.SKILL,
            skillFields({ masteryLevelBase: 40, parentSkillCode: "unarmed" }),
            { name: "Kick", actor, shortcode: "kck", id: "skill00000000002" },
        );
        const weapon = makeItemLogic(
            WeaponGearLogic,
            ITEM_KIND.WEAPONGEAR,
            weaponFields({
                strikeModes: [meleeModeData({ assocSkillCode: "swd" })],
                containerId: "pack000000000000",
                sharedWithCohortIds: ["lost-band", "Actor.gone"],
                craftSkillCode: "wsm",
                craftSecondarySkillCodes: ["mtl"],
            }),
            { name: "Broadsword", actor, id: "weapon0000000001" },
        );
        const mystery = makeItemLogic(
            MysteryLogic,
            ITEM_KIND.MYSTERY,
            {
                levelBase: 0,
                charges: { value: 0, max: 0 },
                assocSkillCode: "ritual",
                assocAffiliationCode: "larani",
            },
            { name: "Blessing", actor, id: "mystery000000001" },
        );
        return { actor, skill, technique, weapon, mystery };
    }

    it("loads, prepares its data and renders, with one warning per missing reference", () => {
        const { skill, technique, weapon, mystery } = brokenActor();
        const all = [skill, technique, weapon, mystery];

        // Data preparation runs many times in a session.
        expect(() => prepare(...all)).not.toThrow();
        expect(() => prepare(...all)).not.toThrow();

        // No missing reference feeds a number silently: the Skill Base and the
        // adopting skill's mastery level are marked unavailable.
        expect(skill.skillBaseValid).toBe(false);
        expect(skill.masteryLevel.disabled).toBe("SOHL.MasteryLevel.ParentSkillMissing");
        // A skill that does not adopt its parent keeps its own value to roll.
        expect(technique.masteryLevel.base).toBe(40);
        expect(technique.masteryLevel.disabled).toBe("");
        expect(weapon.containedIn).toBeUndefined();
        expect(weapon.sharedWithCohorts).toEqual([]);
        expect(mystery.assocSkill).toBeUndefined();

        // The Skills tab renders, showing the unavailable Skill Base as such.
        const skillGroups = buildSkillGroups(
            [skill, technique].map((s) => ({
                id: s.id,
                uuid: s.uuid,
                name: s.name,
                img: "",
                subType: s.data.subType,
                sb: s.skillBase,
                sbValid: s.skillBaseValid,
                ml: s.masteryLevel.base,
                index: s.masteryLevel.index,
                eml: s.masteryLevel.effective,
                fate: s.fateMasteryLevel?.effective ?? 0,
                emlDeltaLabel: s.masteryLevel.deltaLabel,
                fateDeltaLabel: "",
                disabled: !!s.masteryLevel.disabled,
                canImprove: false,
                improveFlag: false,
                notes: "",
            })),
            ["social"],
            (subType) => subType,
        );
        const html = renderTemplateReal("systems/sohl/templates/actor/being/skills.hbs", {
            skillGroups,
        });
        expect(html).toContain("Harnic");
        expect(html).toContain("Kick");
        expect(html.match(/class="ledger__row"/g)).toHaveLength(2);
        expect(html).toContain("ledger__cell--dim");

        // Exactly one warning per distinct missing reference.
        const refs = warnedRefs();
        expect(new Set(refs).size).toBe(refs.length);
        expect(refs.sort()).toEqual(
            [
                "str",
                "dex",
                "lang",
                "unarmed",
                "swd",
                "pack000000000000",
                "lost-band",
                "Actor.gone",
                "ritual",
                "larani",
            ].sort(),
        );
    });
});
