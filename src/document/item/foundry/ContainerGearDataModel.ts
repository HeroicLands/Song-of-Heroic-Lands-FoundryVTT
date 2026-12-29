/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { GearDataModel } from "@src/document/item/foundry/GearDataModel";
import { ContainerGearLogic, ContainerGearData } from "@src/document/item/logic/ContainerGearLogic";
import { ITEM_KIND } from "@src/utils/constants";
const { NumberField } = foundry.data.fields;

/**
 * Builds the data schema for the Container Gear item, extending the base gear
 * schema with the container's maximum capacity field.
 * @returns The Foundry data schema for the container gear.
 */
function defineContainerGearSchema(): foundry.data.fields.DataSchema {
    return {
        ...GearDataModel.defineSchema(),
        maxCapacityBase: new NumberField({
            integer: true,
            initial: 0,
            min: 0,
        }),
    };
}

type ContainerGearSchema = ReturnType<typeof defineContainerGearSchema>;

/** @internal */
export class ContainerGearDataModel<
    TSchema extends foundry.data.fields.DataSchema = ContainerGearSchema,
    TLogic extends ContainerGearLogic<ContainerGearData> = ContainerGearLogic<ContainerGearData>,
>
    extends GearDataModel<TSchema, TLogic>
    implements ContainerGearData<TLogic>
{
    /** @inheritDoc */
    static override readonly LOCALIZATION_PREFIXES = [
        "SOHL.ContainerGear",
        "SOHL.Gear",
        "SOHL.Item",
    ];
    /** @inheritDoc */
    static override readonly kind = ITEM_KIND.CONTAINERGEAR;
    maxCapacityBase!: number;

    /**
     * Returns the Foundry data schema for the container gear item.
     * @returns The container gear data schema.
     */
    static override defineSchema(): foundry.data.fields.DataSchema {
        return defineContainerGearSchema();
    }
}
