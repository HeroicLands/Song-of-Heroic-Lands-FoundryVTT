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

import { SohlItemDataModel } from "@src/document/item/foundry/SohlItemDataModel";
import { GearLogic, GearData } from "@src/document/item/logic/GearLogic";
const { StringField, NumberField, BooleanField, ArrayField, DocumentIdField } = foundry.data.fields;

/**
 * Builds the Foundry data schema shared by all gear items (quantity, weight,
 * value, carried state, quality, current and maximum durability, crafting
 * inputs, container and sharing). Worn state is armor-only and lives on
 * {@link ArmorGearDataModel} as `isWorn`.
 * @returns The gear data schema.
 */
function defineGearDataSchema(): foundry.data.fields.DataSchema {
    return {
        ...SohlItemDataModel.defineSchema(),
        quantity: new NumberField({
            integer: true,
            initial: 1,
            min: 0,
        }),
        weightBase: new NumberField({
            initial: 0,
            min: 0,
        }),
        valueBase: new NumberField({
            initial: 0,
            min: 0,
        }),
        isCarried: new BooleanField({ initial: true }),
        qualityBase: new NumberField({
            integer: true,
            initial: 0,
        }),
        durabilityBase: new NumberField({
            integer: true,
            initial: 0,
            min: 0,
        }),
        durabilityValue: new NumberField({
            integer: true,
            nullable: true,
            min: 0,
            initial: null,
        }),
        craftCost: new NumberField({ nullable: true, initial: null, min: 0 }),
        craftTime: new NumberField({ nullable: true, initial: null, min: 0 }),
        craftSkillCode: new StringField({
            nullable: false,
            trim: false,
            initial: "",
            validate: (value: string) => value === "" || value.trim().length > 0,
        }),
        craftSecondarySkillCodes: new ArrayField(
            new StringField({
                nullable: false,
                blank: false,
                trim: false,
                validate: (value: string) => value.trim().length > 0,
            }),
            { initial: [] },
        ),
        containerId: new DocumentIdField(),
        sharedWithCohortIds: new ArrayField(new StringField(), {
            initial: [],
        }),
    };
}

type GearDataSchema = ReturnType<typeof defineGearDataSchema>;

/** @internal */
export abstract class GearDataModel<
    TSchema extends foundry.data.fields.DataSchema = GearDataSchema,
    TLogic extends GearLogic<GearData> = GearLogic<GearData>,
> extends SohlItemDataModel<TSchema, TLogic> {
    quantity!: number;
    weightBase!: number;
    valueBase!: number;
    qualityBase!: number;
    durabilityBase!: number;
    /** Current durability; null represents a full pool. */
    durabilityValue!: number | null;
    /** Crafting expense in the setting's unit, or null when unknown. */
    craftCost!: number | null;
    /** Crafting time in hours, or null when unknown. */
    craftTime!: number | null;
    /** Producer skill shortcode, or an empty string when unspecified. */
    craftSkillCode!: string;
    /** Ordered secondary skill shortcodes used to produce the item. */
    craftSecondarySkillCodes!: string[];
    sharedWithCohortIds!: string[];
    containerId!: string | null;
    isCarried!: boolean;

    /**
     * Returns the Foundry data schema for the gear item.
     * @returns The gear data schema.
     */
    static override defineSchema(): foundry.data.fields.DataSchema {
        return defineGearDataSchema();
    }
}
