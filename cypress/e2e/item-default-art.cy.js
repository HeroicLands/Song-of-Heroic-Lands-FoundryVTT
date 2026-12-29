// This file is part of HeroicLands.
// Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
// SPDX-License-Identifier: GPL-3.0-or-later

// Runtime default-artwork: a freshly-created item with no explicit `img` gets
// its per-type themed default (SohlItem.getDefaultArtwork), not Foundry's white
// `icons/svg/item-bag.svg`. The shared map holds pathnames, so each assertion
// is the Foundry address the runtime derives from one.

const BAG = "icons/svg/item-bag.svg";

describe("item default artwork", () => {
    before(() => cy.login().then(() => cy.cleanupWorld()));
    afterEach(() => cy.cleanupWorld());

    it("SohlItem.getDefaultArtwork maps known types and falls back for unknown", () => {
        cy.foundry((win) => {
            const Cls = win.CONFIG.Item.documentClass;
            return {
                trauma: Cls.getDefaultArtwork({ type: "trauma" }).img,
                affliction: Cls.getDefaultArtwork({ type: "affliction" }).img,
                weapongear: Cls.getDefaultArtwork({ type: "weapongear" }).img,
                unknown: Cls.getDefaultArtwork({ type: "base" }).img,
                noType: Cls.getDefaultArtwork({}).img,
            };
        }).should((art) => {
            expect(art.trauma).to.eq("systems/sohl/icons/injury.svg");
            expect(art.affliction).to.eq("systems/sohl/icons/sick.svg");
            expect(art.weapongear).to.eq("systems/sohl/icons/sword.svg");
            // Unknown/`base`/typeless fall back to Foundry's default (no throw).
            expect(art.unknown).to.eq(BAG);
            expect(art.noType).to.eq(BAG);
        });
    });

    it("a trauma created without an img gets the wound icon, not the bag", () => {
        cy.importActor().as("actor");
        cy.then(function () {
            cy.createItemOn(this.actor, "trauma", { name: "Gash" }).should((item) => {
                expect(item.img).to.eq("systems/sohl/icons/injury.svg");
                expect(item.img).to.not.eq(BAG);
            });
        });
    });

    it("an affliction created without an img gets the sick icon", () => {
        cy.importActor().as("actor");
        cy.then(function () {
            cy.createItemOn(this.actor, "affliction", {
                name: "Ague",
            }).should((item) => {
                expect(item.img).to.eq("systems/sohl/icons/sick.svg");
                expect(item.img).to.not.eq(BAG);
            });
        });
    });

    it("a world (unowned) item created without an img gets its themed default", () => {
        cy.createWorldItem("weapongear", { name: "Blade" }).should((item) => {
            expect(item.img).to.eq("systems/sohl/icons/sword.svg");
            expect(item.img).to.not.eq(BAG);
        });
    });
});
