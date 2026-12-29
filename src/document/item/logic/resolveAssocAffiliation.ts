/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ITEM_KIND } from "@src/utils/constants";
import type { SohlActorLogic } from "@src/document/actor/logic/SohlActorBaseLogic";
import type { AffiliationLogic } from "@src/document/item/logic/AffiliationLogic";
import {
    MISSING_REFERENCE_KIND,
    warnMissingReference,
    type MissingReferenceOwner,
} from "@src/utils/missing-reference";

/**
 * Resolve the faction/**Affiliation** an item draws its standing from, from its
 * associated-affiliation shortcode (`assocAffiliationCode`).
 *
 * Some Mystical Abilities are associated with a particular faction — a religion,
 * an arcane or alchemical school, an ancestor/totem/spirit — whose membership
 * confers an available area, level, circle, or capability separate from the
 * activating skill's own mastery level. That association is recorded as a
 * shortcode and resolved here by looking the Affiliation up on the same actor,
 * exactly as {@link resolveAssocSkill} resolves the activating skill.
 *
 * The result is `undefined` when the actor is unknown, the code is blank, or no
 * Affiliation with that shortcode is embedded on the actor. Returning
 * `undefined` rather than an unchecked cast keeps callers honest: a blank or
 * unmatched code must not masquerade as a present Affiliation.
 *
 * When `owner` is given and a non-blank code names no Affiliation on a known
 * actor, one warning names the code and the owner (see
 * {@link sohl.utils.warnMissingReference}).
 *
 * @param actorLogic - The owning actor's logic (the lookup scope), or `null`/`undefined`.
 * @param assocAffiliationCode - The associated Affiliation's shortcode, possibly blank/`undefined`.
 * @param owner - The item holding the code, to name in the warning.
 * @returns The matching {@link AffiliationLogic}, or `undefined` if none resolves.
 */
export function resolveAssocAffiliation(
    actorLogic: SohlActorLogic<any> | null | undefined,
    assocAffiliationCode: string | null | undefined,
    owner?: MissingReferenceOwner,
): AffiliationLogic | undefined {
    if (!actorLogic || !assocAffiliationCode) return undefined;
    const affiliation = actorLogic.getItemLogic(assocAffiliationCode, ITEM_KIND.AFFILIATION) as
        AffiliationLogic | undefined;
    if (!affiliation && owner) {
        warnMissingReference(MISSING_REFERENCE_KIND.AFFILIATION, assocAffiliationCode, owner);
    }
    return affiliation;
}
