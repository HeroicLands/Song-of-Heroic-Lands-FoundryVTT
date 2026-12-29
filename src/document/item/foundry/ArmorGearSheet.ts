/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SohlItem } from "@src/document/item/foundry/SohlItem";
import { SohlItemSheetBase } from "@src/document/item/foundry/SohlItemSheetBase";

/** @internal */
export class ArmorGearSheet extends SohlItemSheetBase {
    /** @inheritDoc */
    static override PARTS = {
        ...super.PARTS,
        properties: {
            container: { classes: ["tab-body"], id: "tabs" },
            template: "systems/sohl/templates/item/armorgear-properties.hbs",
            scrollable: [""],
        },
    };

    /**
     * Populates the properties tab context with armor gear data.
     *
     * @param context - The sheet render context to augment.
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
            isWorn: system.isWorn,
            qualityBase: system.qualityBase,
            durabilityBase: system.durabilityBase,
            sharedWithCohortIds: system.sharedWithCohortIds,
            material: system.material,
            locations: system.locations,
            protectionBase: system.protectionBase,
            encumbrance: system.encumbrance,
            // An article either carries an encumbrance value or belongs to a
            // group whose cost is charged to the set — the arm harness.
            encumbranceGroup: system.encumbranceGroup,
            perceptionPenaltyBase: system.perceptionPenaltyBase,
        });
    }
}
