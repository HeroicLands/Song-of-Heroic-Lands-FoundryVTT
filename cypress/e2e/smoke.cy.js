/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Smoke test: the seeded world boots as GM with the SoHL system active. This is
 * the baseline that proves the whole harness (seed → serve → login) works;
 * feature specs can build on `cy.login()`.
 */
describe("SoHL E2E smoke", () => {
    it("boots the seeded world as GM with the sohl system", () => {
        cy.login();

        cy.window().its("game.world.id").should("eq", Cypress.expose("worldId"));
        cy.window().its("game.system.id").should("eq", "sohl");
        cy.window().its("game.user.isGM").should("eq", true);
    });
});
