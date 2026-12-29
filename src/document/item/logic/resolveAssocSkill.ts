/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ITEM_KIND } from "@src/utils/constants";
import type { SohlActorLogic } from "@src/document/actor/logic/SohlActorBaseLogic";
import type { SkillLogic } from "@src/document/item/logic/SkillLogic";
import {
    MISSING_REFERENCE_KIND,
    warnMissingReference,
    type MissingReferenceOwner,
} from "@src/utils/missing-reference";

/**
 * Resolve the skill governing an item or strike mode from its associated-skill
 * shortcode (`assocSkillCode`).
 *
 * Several entities carry an `assocSkillCode` and need the mastery level of the
 * named skill: a weapon's and a combat technique's strike modes (Atk/Blk/CX), a
 * mystical ability, and a mystery. They all resolve it the same way — look the
 * skill up on the wielding actor by shortcode — so that lookup lives here once.
 *
 * The result is `undefined` when the actor is unknown, the code is blank, or no
 * skill with that shortcode is embedded on the actor. Returning `undefined`
 * rather than an unchecked `getItemLogic(...) as SkillLogic` keeps callers
 * honest: a blank or unmatched code must not masquerade as a present skill.
 *
 * When `owner` is given and a non-blank code names no skill on a known actor,
 * one warning names the code and the owner (see
 * {@link sohl.utils.warnMissingReference}). A caller that only asks whether
 * the skill is present omits `owner`.
 *
 * @param actorLogic - The wielding actor's logic (the lookup scope), or `null`/`undefined`.
 * @param assocSkillCode - The associated skill's shortcode, possibly blank/`undefined`.
 * @param owner - The item or strike mode holding the code, to name in the warning.
 * @returns The matching {@link SkillLogic}, or `undefined` if none resolves.
 */
export function resolveAssocSkill(
    actorLogic: SohlActorLogic<any> | null | undefined,
    assocSkillCode: string | null | undefined,
    owner?: MissingReferenceOwner,
): SkillLogic | undefined {
    if (!actorLogic || !assocSkillCode) return undefined;
    const skill = actorLogic.getItemLogic(assocSkillCode, ITEM_KIND.SKILL) as
        SkillLogic | undefined;
    if (!skill && owner) warnMissingReference(MISSING_REFERENCE_KIND.SKILL, assocSkillCode, owner);
    return skill;
}
