/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "../support/commands";
import { tagName } from "../support/factories/ids.js";

/**
 * Descriptive personality/physique traits are modelled as Trauma
 * conditions (`psycond` / `physcond`). Their injury-only fields (`levelBase`,
 * `aspect`, `bodyLocationCode`) are nullable so a condition can omit them. This
 * proves a real Foundry client accepts the create and the DataModel validates
 * `null` for those fields — in particular the novel `aspect` StringField that is
 * both `nullable` and `choices`-constrained.
 */
describe("descriptive conditions as trauma items", () => {
    before(() => cy.login());
    afterEach(() => cy.cleanupWorld());

    function createTrauma(win, system) {
        return win.Item.create(
            win.JSON.parse(
                win.JSON.stringify({
                    name: tagName(`${system.subType} cond`),
                    type: "trauma",
                    system,
                }),
            ),
        ).then((doc) => ({
            type: doc.type,
            subType: doc.system.subType,
            category: doc.system.category,
            levelBase: doc.system.levelBase,
            aspect: doc.system.aspect,
            bodyLocationCode: doc.system.bodyLocationCode,
        }));
    }

    it("a physcond trauma keeps its category and leaves injury fields null (schema initial)", () => {
        cy.foundry((win) => createTrauma(win, { subType: "physcond", category: "trait" })).should(
            (r) => {
                expect(r.type).to.eq("trauma");
                expect(r.subType).to.eq("physcond");
                expect(r.category).to.eq("trait");
                expect(r.levelBase).to.eq(null);
                expect(r.aspect).to.eq(null);
                expect(r.bodyLocationCode).to.eq(null);
            },
        );
    });

    it("a psycond trauma with explicit null injury fields validates and loads", () => {
        cy.foundry((win) =>
            createTrauma(win, {
                subType: "psycond",
                category: "quirk",
                levelBase: null,
                aspect: null,
                bodyLocationCode: null,
            }),
        ).should((r) => {
            expect(r.subType).to.eq("psycond");
            expect(r.category).to.eq("quirk");
            expect(r.aspect).to.eq(null);
            expect(r.bodyLocationCode).to.eq(null);
        });
    });
});
