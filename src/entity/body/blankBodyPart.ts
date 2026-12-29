/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { BodyPart } from "@src/entity/body/BodyPart";

/**
 * Build a blank, schema-valid body part.
 *
 * Every field is seeded to the same default the corresponding DataModel schema
 * field (`BeingDataModel` `body.structure.parts[]`) initializes to, so the
 * returned object round-trips a Foundry `update()` into the structure's `parts`
 * array without validation churn. Kept Foundry-free so the
 * {@link sohl.entity.body.BodyPart} editor can seed a valid blank without a live
 * DataModel.
 *
 * Hit locations are **not** nested here — they live in the structure's flat
 * `locations` array and name this part via `bodyPartCode`.
 *
 * @param name - The display name for the new part (defaults to `"Body Part"`).
 * @param shortcode - The part's shortcode (defaults to blank; assigned by the
 *   caller's add flow).
 * @param bodyZoneCode - Shortcode of the owning zone (defaults to blank; stamped
 *   by {@link sohl.entity.body.BodyZone.addPartUpdate}).
 * @returns A fully-populated {@link BodyPart.Data} with default values.
 */
export function blankBodyPart(
    name: string = "Body Part",
    shortcode: string = "",
    bodyZoneCode: string = "",
): BodyPart.Data {
    return {
        shortcode,
        name,
        bodyZoneCode,
        roles: [],
        canHoldItem: false,
        heldItemId: null,
        permanentImpairment: 0,
        permanentlyUnusable: false,
        // The persisted selection weight; the entity's `probWeight` modifier
        // is derived from this.
        probWeight: 0,
    };
}
