/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SohlItem } from "@src/document/item/foundry/SohlItem";
import { SohlItemSheetBase } from "@src/document/item/foundry/SohlItemSheetBase";

/** @internal */
export class ConcoctionGearSheet extends SohlItemSheetBase {
    /** @inheritDoc */
    static override PARTS = {
        ...super.PARTS,
        properties: {
            container: { classes: ["tab-body"], id: "tabs" },
            template: "systems/sohl/templates/item/concoctiongear-properties.hbs",
            scrollable: [""],
        },
    };

    /**
     * Adds concoction-gear fields (quantity, weight/value, carried/equipped
     * flags, quality, durability, sharing, potency, strength) to the
     * properties tab context.
     *
     * @param context - The sheet render context to extend.
     * @param options - The sheet render options.
     * @returns The context augmented with concoction-gear properties.
     */
    protected override async _preparePropertiesContext(
        context: foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>,
        options: foundry.applications.api.DocumentSheetV2.RenderOptions,
    ): Promise<foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>> {
        await super._preparePropertiesContext(context, options);
        const system = this.document.system as any;
        return Object.assign(context, {
            quantity: system.quantity,
            weightBase: system.weightBase,
            valueBase: system.valueBase,
            isCarried: system.isCarried,
            qualityBase: system.qualityBase,
            durabilityBase: system.durabilityBase,
            sharedWithCohortIds: system.sharedWithCohortIds,
            subType: system.subType,
            potency: system.potency,
            strength: system.strength,
        });
    }
}
