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

import { GearLogic, GearData } from "@src/document/item/logic/GearLogic";
import { entity } from "@src/entity/registry";
import type { ImpactModifier } from "@src/entity/modifier/ImpactModifier";
import { ImpactAspect, ProjectileGearSubType } from "@src/utils/constants";

/**
 * Ammunition for ranged weapons.
 *
 * Projectile Gear represents arrows, bolts, sling stones, throwing axes, and
 * other objects launched by missile weapon strike modes. Each projectile defines its own **impact** characteristics
 * (damage dice, modifier, and aspect), which combine with the weapon's base
 * values during attack resolution.
 *
 * Projectiles are categorized by {@link ProjectileGearData.subType | subType}
 * (matching the weapon's `projectileType`) and have a **shortName** for
 * compact display. Quantity tracking (from {@link GearLogic}) represents
 * the number of projectiles remaining.
 *
 * @typeParam TData - The ProjectileGear data interface.
 */
export class ProjectileGearLogic<
    TData extends ProjectileGearData = ProjectileGearData,
> extends GearLogic<TData> {
    /**
     * The projectile's impact (damage) as an {@link ImpactModifier}, synthesized
     * from {@link ProjectileGearData.impactBase}.
     */
    impact!: ImpactModifier;

    /* --------------------------------------------- */
    /* Common Lifecycle Actions                      */
    /* --------------------------------------------- */

    /** @inheritdoc */
    override initialize(): void {
        super.initialize();
        // The flat modifier lives in the ValueModifier base, the single home
        // read by `effective` and `diceFormula`; the roll seed defines only the
        // dice. A `null` field ("does not apply") seeds nothing: the weapon
        // supplies it.
        const impactBase = this.data.impactBase;
        this.impact = new entity.ImpactModifier(
            {
                roll: {
                    numDice: impactBase.numDice,
                    dieFaces: impactBase.die,
                    rolls: [],
                } as any,
                aspect: impactBase.aspect,
            },
            { parent: this },
        ).setBase(impactBase.modifier ?? 0);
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
 * Persisted data backing {@link ProjectileGearLogic}.
 *
 * @typeParam TLogic - The logic class that consumes this data.
 * @remarks The shape of `system` on a `projectilegear` item — i.e. `item.system` (equivalently `item.logic.data`) when `item.type === "projectilegear"`. The backing DataModel implements this interface.
 */
export interface ProjectileGearData<
    TLogic extends ProjectileGearLogic<ProjectileGearData> = ProjectileGearLogic<any>,
> extends GearData<TLogic> {
    /** Projectile category (Arrow, Bolt, Bullet, etc.) */
    subType: ProjectileGearSubType;
    /** Base damage characteristics: dice, modifier, and aspect */
    impactBase: {
        /** Number of impact dice. `null` when the projectile's
         * numDice "does not apply" (the weapon supplies it); `0` means none. */
        numDice: number | null;
        /**
         * Number of sides on each impact die. `null` when the projectile's die
         * "does not apply" (the weapon supplies it); when specified, ≥ 2.
         */
        die: number | null;
        /**
         * Flat modifier added to the impact roll. `null` when the projectile's
         * modifier "does not apply" (the weapon supplies it); `0` means none.
         */
        modifier: number | null;
        /** Damage aspect (e.g. blunt, edged, piercing) of the impact. */
        aspect: ImpactAspect;
    };

    /** Traits that modify the projectile's behavior (e.g., broadhead) */
    traits: {
        /**
         * Indicates if the projectile has a broadhead tip, which provides
         * increased damage to certain targets
         */
        broadhead: boolean;
    };
}
