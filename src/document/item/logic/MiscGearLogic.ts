/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { GearLogic, GearData } from "@src/document/item/logic/GearLogic";

/**
 * General-purpose equipment.
 *
 * Misc Gear is the catch-all category for physical items that don't fit into
 * more specific gear types: tools, torches, rope, rations, clothing, jewelry,
 * and other mundane possessions. It adds no specialized logic beyond the
 * base {@link GearLogic} (weight, value, quality, durability, carry/equip state).
 *
 * @typeParam TData - The MiscGear data interface.
 */
export class MiscGearLogic<TData extends MiscGearData = MiscGearData> extends GearLogic<TData> {
    /* --------------------------------------------- */
    /* Common Lifecycle Actions                      */
    /* --------------------------------------------- */

    /** @inheritdoc */
    override initialize(): void {
        super.initialize();
    }

    /** @inheritdoc */
    override evaluate(): void {
        super.evaluate();
    }

    /** @inheritdoc */
    override finalize(): void {
        super.finalize();
    }
}

/**
 * Persisted data backing {@link MiscGearLogic}.
 *
 * Misc Gear adds no fields of its own; it carries only the inherited
 * {@link GearData} properties.
 *
 * @typeParam TLogic - The logic class that consumes this data.
 * @remarks The shape of `system` on a `miscgear` item — i.e. `item.system` (equivalently `item.logic.data`) when `item.type === "miscgear"`. The backing DataModel implements this interface.
 */
export interface MiscGearData<
    TLogic extends MiscGearLogic<MiscGearData> = MiscGearLogic<any>,
> extends GearData<TLogic> {}
