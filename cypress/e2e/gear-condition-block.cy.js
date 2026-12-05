/*
 * This file is part of the Song of Heroic Lands (SoHL) system for Foundry VTT.
 * Copyright (c) 2024-2026 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 *
 * This work is licensed under the GNU General Public License v3.0 (GPLv3).
 * You may copy, modify, and distribute it under the terms of that license.
 *
 * For full terms, see the LICENSE.md file in the project root or visit:
 * https://www.gnu.org/licenses/gpl-3.0.html
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { toRealm } from "../support/resolve.js";

/** A melee weapongear that can block, rated at `quality`. */
function blockingWeapon(quality) {
    return {
        name: "Arming Sword",
        system: {
            qualityBase: quality,
            durabilityBase: 10,
            strikeModes: [
                {
                    shortcode: "strike",
                    type: "melee",
                    name: "Strike",
                    assocSkillCode: "melee",
                    minParts: 1,
                    attack: { spread: 0, modifier: 0 },
                    impactBase: { numDice: 1, die: 6, modifier: 0, aspect: "edged" },
                    traits: {},
                    lengthBase: 3,
                    defense: {
                        block: { disabled: false, modifier: 0, successLevelMod: 0 },
                        counterstrike: { disabled: false, modifier: 0, successLevelMod: 0 },
                    },
                },
            ],
        },
    };
}

/**
 * Resolve a tied block (both sides a marginal success) made with `weaponId`'s
 * strike mode, with the impact die forced to `dice`, and report what the
 * exchange decided and what the card says about it.
 */
async function resolveTiedBlock(win, actorId, weaponId, dice) {
    const actor = win.game.actors.get(actorId);
    const mode = actor.items.get(weaponId).logic.strikeModes[0];
    const impact = new win.sohl.entity.ImpactModifier(
        { roll: { numDice: 1, dieFaces: 6, rolls: [] }, aspect: "edged" },
        { parent: actor.logic },
    ).setBase(2);
    const side = () => ({
        normSuccessLevel: 1,
        successLevel: 1,
        isSuccess: true,
        isCritical: false,
        roll: { total: 50 },
        mishaps: new Set(),
        masteryLevelModifier: { constrainedEffective: 50, deltas: [] },
        label: "test",
        toJSON: () => ({}),
    });
    const attackResult = {
        ...side(),
        impact,
        title: "Broadsword",
        parent: actor.logic,
        speaker: actor.logic.speaker,
        combatant: { name: "Attacker", actorLogic: actor.logic },
        token: null,
    };
    const defendResult = {
        ...side(),
        testType: win.sohl.utils.TEST_TYPE.BLOCK.id,
        mode,
        combatant: { name: "Defender", actorLogic: actor.logic },
        token: null,
    };
    const result = new win.sohl.entity.CombatResult(
        { attackResult, defendResult, speaker: actor.logic.speaker },
        { parent: actor.logic },
    );
    const rolls = win.sohl.entity.roll.SimpleRoll;
    if (rolls.forcedRemaining !== 0) throw new Error("Forced-die queue belongs to another test");
    try {
        rolls.forceValues(...dice);
        result.opposedTestEvaluate();
    } finally {
        rolls.clearForced();
    }
    const { atkCardData } = win.sohl.document.combatant.logic.buildCombatCardData(result);
    const spec = win.sohl.document.combatant.logic.buildCombatResultCardSpec(atkCardData);
    const before = actor.items.get(weaponId).system.durabilityValue;
    const content = await win.sohl.document.chat.buildActionCard(spec);
    const message = await win.ChatMessage.create(win.structuredClone({ content }));
    return {
        messageId: message.id,
        side: result.weaponDamageSide,
        target: result.weaponDamageItemUuid,
        impact: result.blockedImpact?.total,
        landed: result.attackerLandsBlow || result.defenderLandsBlow,
        injury: !!result.attackerImpact || !!result.cxImpact,
        offer: atkCardData.defWeaponDamageOffer,
        before,
        after: actor.items.get(weaponId).system.durabilityValue,
    };
}

describe("weapon condition on a tied block", () => {
    let actorId;
    let temporaryUserId;
    let temporaryPassword;
    before(() => cy.login().then(() => cy.cleanupWorld()));
    afterEach(() => {
        if (temporaryUserId) {
            cy.login();
            cy.foundry(async (win) => {
                await win.game.users.get(temporaryUserId)?.delete();
                temporaryUserId = undefined;
                temporaryPassword = undefined;
                return true;
            });
        }
        cy.cleanupWorld();
    });

    function armedDefender() {
        cy.importActor().then((actor) => {
            actorId = actor.id;
            cy.ensureSkillML(actor, "melee", 50);
            cy.createItemOn(actor, "weapongear", blockingWeapon(0)).as("weapon");
            cy.prepare(actor);
        });
    }

    it("offers the observed blocked impact without landing an injury or changing the weapon", () => {
        armedDefender();
        cy.then(function () {
            cy.foundry((win) => resolveTiedBlock(win, actorId, this.weapon.id, [6])).should((r) => {
                expect(r.side).to.equal("defender");
                expect(r.target).to.equal(`Actor.${actorId}.Item.${this.weapon.id}`);
                expect(r.impact).to.equal(8);
                expect(r.offer).to.deep.equal({ itemUuid: r.target, impact: r.impact });
                expect(r.landed).to.be.false;
                expect(r.injury).to.be.false;
                expect(r.after).to.equal(r.before);
            });
        });
    });

    it("applies the same result card against the live pool each time its owner accepts", () => {
        armedDefender();
        cy.then(function () {
            const weaponId = this.weapon.id;
            cy.foundry((win) => resolveTiedBlock(win, actorId, weaponId, [6])).then((result) => {
                expect(result.impact).to.be.greaterThan(2);
                cy.foundry(async (win) => {
                    await win.game.actors
                        .get(actorId)
                        .items.get(weaponId)
                        .update(
                            toRealm(win, {
                                "system.durabilityValue": result.impact - 1,
                            }),
                        );
                    return true;
                });
                const button = `[data-message-id="${result.messageId}"] button[data-action="applyDamage"]`;
                cy.get(button).click();
                cy.window().should((win) => {
                    expect(
                        win.game.actors.get(actorId).items.get(weaponId).system.durabilityValue,
                    ).to.equal(result.impact - 2);
                });
                cy.foundry(async (win) => {
                    await win.game.actors
                        .get(actorId)
                        .items.get(weaponId)
                        .update(
                            toRealm(win, {
                                "system.durabilityValue": Math.floor((result.impact - 1) / 2),
                            }),
                        );
                    return true;
                });
                cy.get(button).click();
                cy.window().should((win) => {
                    expect(
                        win.game.actors.get(actorId).items.get(weaponId).system.durabilityValue,
                    ).to.equal(0);
                });
            });
        });
    });

    it("uses the live pool on repeated owner acceptance and observes both strict boundaries", () => {
        armedDefender();
        cy.then(function () {
            const weaponId = this.weapon.id;
            cy.foundry(async (win) => {
                const item = win.game.actors.get(actorId).items.get(weaponId);
                const scope = (impact, itemUuid = item.uuid) => ({
                    skipDialog: true,
                    scope: { impact, itemUuid },
                });
                const values = [];
                for (const impact of [10, 20, 20, 19]) {
                    await item.logic.applyDamage(scope(impact));
                    values.push(item.system.durabilityValue);
                }
                return values;
            }).should("deep.equal", [null, 9, 0, 0]);
        });
    });

    it("refuses a nonowner's damage action without changing condition", () => {
        armedDefender();
        cy.then(function () {
            const weaponId = this.weapon.id;
            cy.foundry(async (win) => {
                temporaryUserId = win.foundry.utils.randomID();
                temporaryPassword = win.crypto.randomUUID();
                await win.User.create(
                    toRealm(win, {
                        _id: temporaryUserId,
                        name: `Gear condition ${win.crypto.randomUUID()}`,
                        role: win.CONST.USER_ROLES.PLAYER,
                        password: temporaryPassword,
                    }),
                    toRealm(win, { keepId: true }),
                );
                await win.game.actors.get(actorId).update(
                    toRealm(win, {
                        "ownership.default": win.CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
                    }),
                );
                return true;
            });
            cy.then(() => cy.login({ userId: temporaryUserId, password: temporaryPassword }));
            cy.foundry(async (win) => {
                expect(win.game.user.id).to.equal(temporaryUserId);
                expect(win.game.user.isGM).to.be.false;
                const item = win.game.actors.get(actorId).items.get(weaponId);
                expect(item.isOwner).to.be.false;
                const before = item.system.durabilityValue;
                const accepted = await item.logic.applyDamage({
                    skipDialog: true,
                    scope: { itemUuid: item.uuid, impact: 99 },
                });
                return { accepted, before, after: item.system.durabilityValue };
            }).should((result) => {
                expect(result.accepted).to.be.false;
                expect(result.after).to.equal(result.before);
            });
            cy.login();
            cy.foundry(
                (win) => win.game.actors.get(actorId).items.get(weaponId).system.durabilityValue,
            ).should("equal", null);
        });
    });

    it("refuses an offer whose target has gone stale", () => {
        armedDefender();
        cy.then(function () {
            const weaponId = this.weapon.id;
            cy.foundry(async (win) => {
                const item = win.game.actors.get(actorId).items.get(weaponId);
                const uuid = item.uuid;
                await item.delete();
                const accepted = await item.logic.applyDamage({
                    skipDialog: true,
                    scope: { itemUuid: uuid, impact: 99 },
                });
                return accepted;
            }).should("equal", false);
        });
    });
});
