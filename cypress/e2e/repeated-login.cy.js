/*
 * This file is part of HeroicLands.
 * Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

describe("Repeated login", () => {
    it("waits for a ready client on both visits", () => {
        cy.login();
        cy.login();
        cy.foundry((win) => win.game.ready).should("eq", true);
    });
});
