/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SohlItem } from "@src/document/item/foundry/SohlItem";
import { SohlItemSheetBase } from "@src/document/item/foundry/SohlItemSheetBase";
import { ITEM_KIND } from "@src/utils/constants";
import { actorItemRefOptions } from "@src/document/item/logic/refOptions";

/** @internal */
export class MysticalAbilitySheet extends SohlItemSheetBase {
    /** @inheritDoc */
    static override PARTS = {
        ...super.PARTS,
        properties: {
            container: { classes: ["tab-body"], id: "tabs" },
            template: "systems/sohl/templates/item/mysticalability-properties.hbs",
            scrollable: [""],
        },
    };

    /**
     * Augments the render context for the mystical-ability properties tab with
     * the ability's system fields (mastery level, improve flag, subtype,
     * associated skill, etc.).
     * @param context - The sheet render context to extend.
     * @param options - The sheet render options.
     * @returns The render context augmented with mystical-ability property data.
     */
    protected override async _preparePropertiesContext(
        context: foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>,
        options: foundry.applications.api.DocumentSheetV2.RenderOptions,
    ): Promise<foundry.applications.api.DocumentSheetV2.RenderContext<SohlItem>> {
        await super._preparePropertiesContext(context, options);
        const system = this.document.system as any;
        return Object.assign(context, {
            skillBaseFormula: system.skillBaseFormula,
            masteryLevelBase: system.masteryLevelBase,
            improveFlag: system.improveFlag,
            subType: system.subType,
            assocSkillCode: system.assocSkillCode,
            assocAffiliationCode: system.assocAffiliationCode,
            levelBase: system.levelBase,
            charges: system.charges,
            // Associated-skill dropdown: the actor's skills when embedded;
            // empty off-actor, so the template falls back to free-text entry.
            embedded: this.document.actor != null,
            assocSkillCodeOptions: actorItemRefOptions(
                this.document.actor?.logic,
                ITEM_KIND.SKILL,
                system.assocSkillCode,
            ),
            // Associated-affiliation dropdown: the actor's affiliations
            // when embedded; empty off-actor → free-text shortcode entry.
            assocAffiliationCodeOptions: actorItemRefOptions(
                this.document.actor?.logic,
                ITEM_KIND.AFFILIATION,
                system.assocAffiliationCode,
            ),
        });
    }
}
