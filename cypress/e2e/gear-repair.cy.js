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

describe("owner-directed gear repair", () => {
    let actorId;
    let gearId;
    let workshopId;
    let pending;
    let ownsDice = false;

    before(() => cy.login().then(() => cy.cleanupWorld()));
    afterEach(() => {
        cy.foundry((win) => {
            if (ownsDice) win.sohl.entity.roll.SimpleRoll.clearForced();
            ownsDice = false;
            return true;
        });
        cy.cleanupWorld();
    });

    function setup(current) {
        cy.importActor().then((actor) => {
            actorId = actor.id;
            cy.ensureSkillML(actor, "wpnc", 90);
            cy.ensureSkillML(actor, "mtlc", 60);
            cy.createItemOn(actor, "weapongear", {
                name: "Repair sword",
                system: {
                    durabilityBase: 10,
                    durabilityValue: current,
                    craftTime: 240,
                    craftSkillCode: "wpnc",
                    craftSecondarySkillCodes: ["mtlc"],
                },
            }).then((item) => {
                gearId = item.id;
            });
            cy.prepare(actor);
        });
    }

    function start(method, dice = []) {
        cy.foundry((win) => {
            const item = win.game.actors.get(actorId).items.get(gearId);
            const rolls = win.sohl.entity.roll.SimpleRoll;
            if (rolls.forcedRemaining) throw new Error("Forced dice belong to another test");
            if (dice.length) {
                rolls.forceValues(...dice);
                ownsDice = true;
            }
            pending = item.logic[method]({
                speaker: item.logic.speaker,
                noChat: true,
                scope: { itemUuid: item.uuid },
            });
            return true;
        });
    }

    function current(expected) {
        cy.foundry(
            (win) => win.game.actors.get(actorId).items.get(gearId).system.durabilityValue,
        ).should("equal", expected);
    }

    it("offers ten percent labor, tests the producer, and restores only after acceptance", () => {
        setup(9);
        start("fieldRepair", [1]);
        cy.get("dialog:visible")
            .last()
            .should("contain", "24 hours")
            .and("contain", "Materials: none");
        current(9);
        cy.submitDialog("accept");
        cy.submitDialog("ok");
        current(9);
        cy.submitDialog("accept");
        cy.foundry(async () => await pending).should("equal", true);
        current(10);
        cy.login();
        current(10);
    });

    it("leaves condition alone when the expense is declined or the pool changes", () => {
        setup(9);
        start("fieldRepair");
        cy.submitDialog("cancel");
        cy.foundry(async () => await pending).should("equal", false);
        current(9);
        start("fieldRepair");
        cy.foundry(async (win) => {
            await win.game.actors
                .get(actorId)
                .items.get(gearId)
                .update(toRealm(win, { "system.durabilityValue": 8 }));
            return true;
        });
        cy.submitDialog("accept");
        cy.foundry(async () => await pending).should("equal", false);
        current(8);
    });

    it("does not restore when the final field-repair offer is declined", () => {
        setup(9);
        start("fieldRepair", [1]);
        cy.submitDialog("accept");
        cy.submitDialog("ok");
        current(9);
        cy.submitDialog("cancel");
        cy.foundry(async () => await pending).should("equal", false);
        current(9);
    });

    it("uses a rated workshop and owned secondary to restore condition through real rolls", () => {
        setup(7);
        cy.createActor("structure", {
            name: "Repair workshop",
            system: { workshopRating: 5 },
        }).then((workshop) => {
            workshopId = workshop.id;
        });
        start("workshopRepair", [1, 1]);
        cy.then(() =>
            cy.get('dialog:visible select[name="workshopUuid"]').select(`Actor.${workshopId}`),
        );
        cy.submitDialog("accept");
        cy.get("dialog:visible")
            .last()
            .should("contain", "24 hours")
            .and("contain", "Materials: none");
        cy.submitDialog("accept");
        cy.submitDialog("ok");
        cy.get('dialog:visible input[name="qualifiers"]').clear().type("1");
        cy.get('dialog:visible input[name="time"]').should("not.exist");
        cy.submitDialog("ok");
        current(7);
        cy.get("dialog:visible").last().should("contain", "Restore 1 current durability");
        cy.submitDialog("accept");
        cy.foundry(async () => await pending).should("equal", true);
        current(8);
        cy.login();
        current(8);
    });
    it("refuses workshop repair without the required owned secondary", () => {
        setup(7);
        cy.foundry(async (win) => {
            const item = win.game.actors.get(actorId).items.get(gearId);
            await item.update(toRealm(win, { "system.craftSecondarySkillCodes": ["missing"] }));
            return true;
        });
        start("workshopRepair");
        cy.foundry(async () => await pending).should("equal", false);
        current(7);
    });

    it("rechecks a workshop rating before the skill test", () => {
        setup(7);
        cy.createActor("structure", {
            name: "Repair workshop",
            system: { workshopRating: 5 },
        }).then((workshop) => {
            workshopId = workshop.id;
        });
        start("workshopRepair");
        cy.then(() =>
            cy.get('dialog:visible select[name="workshopUuid"]').select(`Actor.${workshopId}`),
        );
        cy.submitDialog("accept");
        cy.get("dialog:visible").last().should("contain", "24 hours");
        cy.foundry(async (win) => {
            await win.game.actors
                .get(workshopId)
                .update(toRealm(win, { "system.workshopRating": 4 }));
            return true;
        });
        cy.submitDialog("accept");
        cy.foundry(async () => await pending).should("equal", false);
        current(7);
    });
});
