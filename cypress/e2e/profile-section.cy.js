/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Being Profile tab: the biography editor must bind to a real datamodel
 * field. It must not target `system.biography`, which is not in the actor
 * schema, so it always rendered empty and edits were silently dropped. It now
 * binds to `system.dossier` ("rich-text dossier / background notes").
 */
import { toRealm } from "../support/resolve";

describe("Being Profile tab", () => {
    before(() => cy.login().then(() => cy.cleanupWorld()));
    afterEach(() => cy.cleanupWorld());

    it("renders the enriched dossier in the biography editor", () => {
        cy.importActor().then((actor) => {
            cy.foundry((win) =>
                win.game.actors
                    .get(actor.id)
                    .update(
                        toRealm(win, {
                            "system.dossier": "<p>Born of the northern clans.</p>",
                        }),
                    )
                    .then(() => null),
            );
            cy.openSheet(actor);
            cy.switchTab("profile", "primary");
            cy.get('section.tab[data-tab="profile"]').should(
                "contain.text",
                "Born of the northern clans.",
            );
            // The ProseMirror editor binds the real field via `name` so edits
            // persist. Re-query (rather than chaining `.find`) — the editor
            // enriches asynchronously and detaches the prior subtree.
            cy.get('section.tab[data-tab="profile"] [name="system.dossier"]').should("exist");
        });
    });
});
