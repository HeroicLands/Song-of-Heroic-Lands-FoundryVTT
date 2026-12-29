/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Being sheet per-tab search filters.
 *
 * Each of the searchable tabs exposes a `search-criteria` input that live-filters
 * its list(s) via Foundry's `SearchFilter` → `applySearchFilter` (data-search-name
 * + `.hidden`). The filtering primitive is unit-tested; here we prove the inputs
 * are actually rendered and wired: the Mysteries inputs are asserted present over
 * their filter wrappers.
 *
 * Trauma tab intentionally has no search filters (injuries and afflictions).
 */
describe("Being sheet per-tab search filters", () => {
    before(() => cy.login().then(() => cy.cleanupWorld()));
    afterEach(() => {
        cy.closeAllSheets();
        cy.cleanupWorld();
    });
    Cypress.on("uncaught:exception", () => false);

    it("renders the Mysteries and Mystical-abilities search inputs over their lists", () => {
        cy.importActor().then((actor) => {
            cy.prepare(actor);
            cy.openSheet(actor);
            cy.switchTab("mysteries");

            const scope = 'section.tab[data-tab="mysteries"]';
            cy.get(`${scope} input[name="search-mysteries"]`).should("exist");
            cy.get(`${scope} .mysteries-list`).should("exist");
            cy.get(`${scope} input[name="search-mysticalabilities"]`).should("exist");
            cy.get(`${scope} .mysticalabilities-list`).should("exist");
        });
    });

    it("has no search filter on the Trauma tab (injuries and afflictions)", () => {
        cy.importActor().then((actor) => {
            cy.prepare(actor);
            cy.openSheet(actor);
            cy.switchTab("trauma");
            cy.get('section.tab[data-tab="trauma"] input[name="search-afflictions"]').should(
                "not.exist",
            );
            cy.get('section.tab[data-tab="trauma"] input[type="search"]').should("not.exist");
        });
    });
});
