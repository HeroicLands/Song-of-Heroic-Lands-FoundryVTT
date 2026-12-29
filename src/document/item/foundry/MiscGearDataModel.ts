/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { GearDataModel } from "@src/document/item/foundry/GearDataModel";
import { MiscGearLogic, MiscGearData } from "@src/document/item/logic/MiscGearLogic";
import { ITEM_KIND } from "@src/utils/constants";

/**
 * Builds the data schema for miscellaneous gear, inheriting all base gear fields.
 *
 * @returns The miscellaneous gear data schema.
 */
function defineMiscGearSchema(): foundry.data.fields.DataSchema {
    return {
        ...GearDataModel.defineSchema(),
    };
}

type MiscGearSchema = ReturnType<typeof defineMiscGearSchema>;

/** @internal */
export class MiscGearDataModel<
    TSchema extends foundry.data.fields.DataSchema = MiscGearSchema,
    TLogic extends MiscGearLogic<MiscGearData> = MiscGearLogic<MiscGearData>,
>
    extends GearDataModel<TSchema, TLogic>
    implements MiscGearData<TLogic>
{
    /**
     * Localization prefixes for the misc-gear schema.
     *
     * @remarks Misc gear adds no fields of its own — its schema is exactly
     * {@link GearDataModel}'s — and its effect keys borrow the
     * shared `SOHL.Gear.*` labels too, so a `SOHL.MiscGear` prefix would resolve
     * to nothing. Add it back with the first MiscGear-specific field.
     */
    static override readonly LOCALIZATION_PREFIXES = ["SOHL.Gear", "SOHL.Item"];
    /** @inheritDoc */
    static override readonly kind = ITEM_KIND.MISCGEAR;

    /**
     * Defines the data schema for a miscellaneous gear item.
     *
     * @returns The miscellaneous gear data schema.
     */
    static override defineSchema(): foundry.data.fields.DataSchema {
        return defineMiscGearSchema();
    }
}
