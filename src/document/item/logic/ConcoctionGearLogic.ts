/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { GearLogic, GearData } from "@src/document/item/logic/GearLogic";
import { ConcoctionGearPotency, ConcoctionGearSubType } from "@src/utils/constants";

/**
 * A consumable alchemical mixture.
 *
 * Concoction Gear represents potions, poisons, salves, elixirs, and other
 * prepared substances that produce effects when consumed, applied, or
 * administered. Each concoction has:
 *
 * - A {@link ConcoctionGearData.subType | subType} categorizing the concoction
 * - A {@link ConcoctionGearData.potency | potency} level
 * - A **strength** value determining effectiveness
 *
 * Concoctions are typically attached to Beings and can apply
 * {@link AfflictionLogic | Afflictions} or other effects when used.
 *
 * Inherits weight, value, quality, and durability tracking from {@link GearLogic}.
 *
 * @typeParam TData - The ConcoctionGear data interface.
 */
export class ConcoctionGearLogic<
    TData extends ConcoctionGearData = ConcoctionGearData,
> extends GearLogic<TData> {
    /**
     * Numeric effectiveness rating of the concoction, mirrored from
     * {@link ConcoctionGearData.strength}.
     */
    strength!: number;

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
 * Persisted data backing {@link ConcoctionGearLogic}.
 *
 * @typeParam TLogic - The logic class that consumes this data.
 * @remarks The shape of `system` on a `concoctiongear` item — i.e. `item.system` (equivalently `item.logic.data`) when `item.type === "concoctiongear"`. The backing DataModel implements this interface.
 */
export interface ConcoctionGearData<
    TLogic extends ConcoctionGearLogic<ConcoctionGearData> = ConcoctionGearLogic<any>,
> extends GearData<TLogic> {
    /** Concoction category (Mundane, Exotic, Elixir) */
    subType: ConcoctionGearSubType;
    /** Potency level (Mild, Strong, Great) */
    potency: ConcoctionGearPotency;
    /** Numeric effectiveness rating */
    strength: number;
}
