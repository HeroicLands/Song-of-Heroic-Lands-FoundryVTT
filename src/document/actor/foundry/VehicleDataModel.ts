/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SohlActorDataModel } from "@src/document/actor/foundry/SohlActorDataModel";
import {
    ACTOR_KIND,
    VEHICLE_OCCUPANT_ROLE,
    VehicleOccupantRoleChoices,
} from "@src/utils/constants";
import type { VehicleData, VehicleOccupant } from "@src/document/actor/logic/VehicleLogic";
import { VehicleLogic } from "@src/document/actor/logic/VehicleLogic";

const { ArrayField, SchemaField, StringField, NumberField } = foundry.data.fields;

/**
 * Defines the data schema for the Vehicle actor.
 *
 * @returns The data schema for the Vehicle actor.
 */
function defineVehicleDataSchema(): foundry.data.fields.DataSchema {
    return {
        ...SohlActorDataModel.defineSchema(),
        occupantCapacity: new foundry.data.fields.NumberField({
            initial: 0,
            min: 0,
            integer: true,
            nullable: false,
        }),
        carryingCapacity: new foundry.data.fields.NumberField({
            initial: 0,
            min: 0,
            nullable: false,
        }),
        occupants: new ArrayField(
            new SchemaField({
                actorCodeOrUuid: new StringField({
                    nullable: false,
                    required: true,
                }),
                role: new StringField({
                    choices: VehicleOccupantRoleChoices,
                    initial: VEHICLE_OCCUPANT_ROLE.PASSENGER,
                }),
                quantity: new NumberField({
                    required: false,
                    nullable: false,
                    initial: 1,
                }),
                title: new StringField({
                    blank: false,
                    nullable: true,
                    initial: null,
                }),
            }),
            {
                initial: [],
            },
        ),
    };
}

type VehicleDataSchema = ReturnType<typeof defineVehicleDataSchema>;

/**
 * The Foundry VTT data model for the Vehicle actor.
 * @internal
 */
export class VehicleDataModel<
    TSchema extends foundry.data.fields.DataSchema = VehicleDataSchema,
    TLogic extends VehicleLogic<VehicleData> = VehicleLogic<VehicleData>,
> extends SohlActorDataModel<TSchema, TLogic> {
    /** @inheritDoc */
    static override readonly LOCALIZATION_PREFIXES = ["SOHL.Vehicle", "SOHL.Actor"];
    /** @inheritDoc */
    static override readonly kind = ACTOR_KIND.VEHICLE;
    occupants!: VehicleOccupant[];
    occupantCapacity!: number;
    carryingCapacity!: number;

    /**
     * Returns the Foundry data schema for the vehicle actor.
     * @returns The vehicle data schema.
     */
    static override defineSchema(): foundry.data.fields.DataSchema {
        return defineVehicleDataSchema();
    }
}
