/*
 * This file is part of HeroicLands.
 * Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/** Live document/escrow proof; document action owner gates are covered separately. */
describe("Grab participant inventory", () => {
    const ids = [];
    let sourceId, targetId, offerId, pending;
    before(() => cy.login());
    afterEach(() =>
        cy.foundry(async (win) => {
            for (const id of ids.splice(0)) {
                const actor = win.game.actors.get(id);
                if (actor) await actor.delete();
            }
            return true;
        }),
    );
    it("releases both grips, moves container contents with fixed IDs, and accepts once", () => {
        cy.importActor().then((a) => {
            sourceId = a.id;
            ids.push(a.id);
        });
        cy.importActor().then((a) => {
            targetId = a.id;
            ids.push(a.id);
        });
        cy.foundry(async (win) => {
            const source = win.game.actors.get(sourceId),
                target = win.game.actors.get(targetId);
            const [bag, child] = await target.createEmbeddedDocuments(
                "Item",
                win.structuredClone([
                    {
                        name: "Grab test container",
                        type: "containergear",
                        system: { shortcode: "taketestbag", isCarried: true },
                    },
                    {
                        name: "Grab test contents",
                        type: "miscgear",
                        system: { shortcode: "taketestcontents", isCarried: true },
                    },
                ]),
            );
            await child.update(win.structuredClone({ "system.containerId": bag.id }));
            const hands = target.logic.body.structure.parts.filter((p) => p.canHoldItem);
            if (hands.length < 2) throw new Error("Grab fixture needs two holding limbs");
            await target.logic.data.update(
                target.logic.body.structure.setPartFieldsUpdate(
                    hands
                        .slice(0, 2)
                        .map((p) => ({ index: p.index, changes: { heldItemId: bag.id } })),
                ),
            );
            const sourceHands = source.logic.body.structure.parts.filter((p) => p.canHoldItem);
            await source.logic.data.update(
                source.logic.body.structure.setPartFieldsUpdate(
                    sourceHands.map((p) => ({ index: p.index, changes: { heldItemId: null } })),
                ),
            );
            offerId = win.foundry.utils.randomID();
            await target.setFlag(
                "sohl",
                `strengthTrialOffers.${offerId}`,
                win.structuredClone({
                    id: offerId,
                    initiatorUuid: source.uuid,
                    initiatorUserId: win.game.user.id,
                    targetUuid: target.uuid,
                    targetUserId: win.game.user.id,
                    mode: {},
                    targetPartCode: hands[0].shortcode,
                    availableTA: 0,
                    status: "settled",
                    settled: {
                        targetPartCode: hands[0].shortcode,
                        technique: "grab",
                        choice: { partCodes: [], impactTacticalAdvantages: 0 },
                        outcome: { initiatorWins: true },
                    },
                }),
            );
            pending = target.logic.releaseGrab({ scope: { offerId, targetUuid: target.uuid } });
            return true;
        });
        cy.get('dialog button[data-action="ok"]')
            .filter(":visible")
            .last()
            .should("be.visible")
            .click();
        cy.foundry(async (win) => {
            await pending;
            const target = win.game.actors.get(targetId),
                source = win.game.actors.get(sourceId);
            const escrow = target.getFlag("sohl", `strengthTrialOffers.${offerId}`).grab;
            expect(escrow.status).to.equal("released");
            expect(escrow.sourceIds.every((id) => !target.items.has(id))).to.equal(true);
            expect(
                target.logic.body.structure.parts.every(
                    (p) => !escrow.sourceIds.includes(p.heldItemId),
                ),
            ).to.equal(true);
            pending = source.logic.acceptGrab({ scope: { offerId, targetUuid: target.uuid } });
            return true;
        });
        cy.get('dialog button[data-action="ok"]')
            .filter(":visible")
            .last()
            .should("be.visible")
            .click();
        cy.foundry(async (win) => {
            await pending;
            const target = win.game.actors.get(targetId),
                source = win.game.actors.get(sourceId);
            const escrow = target.getFlag("sohl", `strengthTrialOffers.${offerId}`).grab;
            const before = source.items.size;
            await source.logic.acceptGrab({ scope: { offerId, targetUuid: target.uuid } });
            expect(source.items.size).to.equal(before);
            expect(escrow.items.every((data) => source.items.has(data._id))).to.equal(true);
            const contents = escrow.items.find((data) => data.system.containerId === escrow.rootId);
            expect(source.items.get(contents._id).system.containerId).to.equal(escrow.rootId);
            expect(
                source.logic.body.structure.parts.some((p) => p.heldItemId === escrow.rootId),
            ).to.equal(true);
            expect(source.getFlag("sohl", `grabAccepted.${offerId}`).itemId).to.equal(
                escrow.rootId,
            );
            return true;
        });
    });
});
