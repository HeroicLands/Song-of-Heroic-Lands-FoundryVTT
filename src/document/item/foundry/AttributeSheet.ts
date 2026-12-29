/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SohlItem } from "@src/document/item/foundry/SohlItem";
import { SohlItemSheetBase } from "@src/document/item/foundry/SohlItemSheetBase";

/** @internal */
export class AttributeSheet extends SohlItemSheetBase {
    /** @inheritDoc */
    static override PARTS = {
        ...super.PARTS,
        properties: {
            container: { classes: ["tab-body"], id: "tabs" },
            template: "systems/sohl/templates/item/attribute-properties.hbs",
            scrollable: [""],
        },
    };

    /**
     * Adds attribute-specific fields to the properties tab context.
     *
     * @remarks
     * `scoreBase` and `initDiceFormula` are editable scalar fields that save via
     * the standard sheet form submission. `valueDesc` and `impairedByRoles` are
     * arrays surfaced read-only; live array editing depends on the array-editor
     * wiring in {@link SohlDataModel}, which is not currently active.
     * @param context - The render context to augment.
     * @param options - Sheet render options.
     * @returns The context extended with attribute properties.
     */
    protected override async _preparePropertiesContext(
        context: foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>,
        options: foundry.applications.api.DocumentSheetV2.RenderOptions,
    ): Promise<foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>> {
        await super._preparePropertiesContext(context, options);
        const system = this.document.system as any;
        return Object.assign(context, {
            scoreBase: system.scoreBase,
            initDiceFormula: system.initDiceFormula,
            valueDesc: system.valueDesc ?? [],
            impairedByRoles: system.impairedByRoles ?? [],
        });
    }
}
