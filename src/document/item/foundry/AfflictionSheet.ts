/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SohlItem } from "@src/document/item/foundry/SohlItem";
import { SohlItemSheetBase } from "@src/document/item/foundry/SohlItemSheetBase";

/** @internal */
export class AfflictionSheet extends SohlItemSheetBase {
    /** @inheritDoc */
    static override PARTS = {
        ...super.PARTS,
        properties: {
            container: { classes: ["tab-body"], id: "tabs" },
            template: "systems/sohl/templates/item/affliction-properties.hbs",
            scrollable: [""],
        },
    };

    /**
     * Augments the render context for the affliction properties tab with the
     * affliction's system fields (subtype, category, dormant/treated state,
     * diagnosis bonus, level, etc.).
     * @param context - The sheet render context to extend.
     * @param options - The sheet render options.
     * @returns The render context augmented with affliction property data.
     */
    protected override async _preparePropertiesContext(
        context: foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>,
        options: foundry.applications.api.DocumentSheetV2.RenderOptions,
    ): Promise<foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>> {
        await super._preparePropertiesContext(context, options);
        const system = this.document.system as any;
        return Object.assign(context, {
            subType: system.subType,
            category: system.category,
            isDormant: system.isDormant,
            treatmentDate: system.treatmentDate,
            onsetFormula: system.onsetFormula,
            levelBase: system.levelBase,
            healingRateBase: system.healingRateBase,
            contagionIndexBase: system.contagionIndexBase,
            transmission: system.transmission,
            outcome: system.outcome,
        });
    }
}
