/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SohlItem } from "@src/document/item/foundry/SohlItem";
import { SohlItemSheetBase } from "@src/document/item/foundry/SohlItemSheetBase";

/** @internal */
export class MiscGearSheet extends SohlItemSheetBase {
    /** @inheritDoc */
    static override PARTS = {
        ...super.PARTS,
        properties: {
            container: { classes: ["tab-body"], id: "tabs" },
            template: "systems/sohl/templates/item/miscgear-properties.hbs",
            scrollable: [""],
        },
    };

    /**
     * Prepare the Properties tab context with miscellaneous gear fields
     * (quantity, weight, value, carry/equip state, quality, durability,
     * and cohort sharing).
     *
     * @param context - The render context to augment with gear properties.
     * @param options - The sheet render options.
     * @returns The augmented render context.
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
        });
    }
}
