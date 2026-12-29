/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { itemSheetSuite } from "../support/itemSheetSuite.js";

itemSheetSuite("attribute");

/**
 * The Properties tab's two scalar fields must not render with **empty**
 * `<label>`s, which leaves a reader looking at `10` and `3d6` side by side with
 * nothing saying which is which. `formGroup` labels a field from `field.label`,
 * which Foundry's `Localization.localizeSchema` only assigns when a
 * `<PREFIX>.FIELDS.<path>.label` key exists, so `lang/en.json` must carry
 * `SOHL.Attribute.FIELDS.*` entries.
 *
 * The unit suite guards the keys' presence; only a live client proves
 * `localizeSchema` actually resolved them onto the rendered control, since the
 * Node template harness stubs `formGroup`.
 */
describe("attribute sheet field labels", () => {
    before(() => cy.login().then(() => cy.cleanupWorld()));
    afterEach(() => cy.cleanupWorld());
    Cypress.on("uncaught:exception", () => false);

    it("labels Score and Init Dice Formula on the Properties tab", () => {
        cy.createWorldItem("attribute", { name: "Strength" }).then((item) => {
            cy.openSheet(item);
            // Item sheets declare their tabs in the "sheet" group.
            cy.switchTab("properties", "sheet");
            cy.foundry((win) => {
                const root = win.game.items.get(item.id).sheet.element;
                const labelFor = (name) => {
                    const input = root.querySelector(`[name="${name}"]`);
                    const group = input?.closest(".form-group");
                    return group?.querySelector("label")?.textContent.trim();
                };
                return {
                    score: labelFor("system.scoreBase") ?? null,
                    initDice: labelFor("system.initDiceFormula") ?? null,
                };
            }).should((l) => {
                expect(l.score, "scoreBase label").to.eq("Score");
                expect(l.initDice, "initDiceFormula label").to.eq("Init Dice Formula");
            });
        });
    });
});
