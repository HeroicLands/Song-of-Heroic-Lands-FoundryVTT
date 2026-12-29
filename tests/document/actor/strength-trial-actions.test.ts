/*
 * This file is part of HeroicLands.
 * Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
const port = vi.hoisted(() => ({
    user: "source-owner",
    actors: new Map<string, any>(),
    dialog: vi.fn(),
    card: vi.fn(),
    die: vi.fn(),
    mode: undefined as any,
    seq: 0,
}));
vi.mock("@src/core/FoundryHelpers", () => ({
    dialog: port.dialog,
    fvttCurrentUser: () => ({ id: port.user }),
    fvttResolveUuid: (id: string) => port.actors.get(id),
    fvttRandomId: () => `destination${++port.seq}`,
}));
vi.mock("@src/document/chat/action-card", () => ({ postActionCard: port.card }));
vi.mock("@src/entity/roll/SimpleRoll", () => ({
    SimpleRoll: class {
        roll() {
            return port.die();
        }
    },
}));
vi.mock("@src/entity/strikemode/StrikeModeBase", () => ({
    StrikeModeBase: { fromPointerData: () => port.mode },
}));
import {
    offerStrengthTrial,
    beginStrengthTrial,
    respondStrengthTrial,
} from "@src/document/actor/logic/strength-trial-actions";
import { releaseGrab, acceptGrab } from "@src/document/actor/logic/grab";
function destinationDocument(data: any) {
    return {
        id: data._id,
        ...data,
        getFlag: (scope: string, key: string) => data.flags?.[scope]?.[key],
    };
}
function participant(id: string) {
    const records = new Map<string, any>();
    const items = new Map<string, any>();
    const parts = ["left", "right"].map((shortcode, index) => ({
        shortcode,
        index,
        name: shortcode,
        canHoldItem: true,
        heldItemId: null as string | null,
        immobilized: false,
        roles: ["hand"],
        side: shortcode,
    }));
    const actor: any = {
        uuid: `Actor.${id}`,
        id,
        type: "being",
        documentName: "Actor",
        name: id,
        isOwner: true,
        items,
        getFlag: (_: string, key: string) => records.get(key),
        setFlag: vi.fn(async (_: string, key: string, value: any) =>
            records.set(key, structuredClone(value)),
        ),
        deleteEmbeddedDocuments: vi.fn(async (_: string, ids: string[]) =>
            ids.forEach((id) => items.delete(id)),
        ),
        createEmbeddedDocuments: vi.fn(async (_: string, data: any[]) =>
            data.forEach((d) => items.set(d._id, destinationDocument(d))),
        ),
        updateEmbeddedDocuments: vi.fn(async (_: string, data: any[]) =>
            data.forEach((d) => (items.get(d._id).system.isCarried = d["system.isCarried"])),
        ),
    };
    // Foundry collections iterate documents rather than Map entries.
    (items as any)[Symbol.iterator] = function* () {
        yield* this.values();
    };
    const logic: any = {
        actor,
        speaker: {},
        dominantSide: "right",
        getItemLogic: () => ({ score: { effective: 12 } }),
        body: { structure: { parts, setPartFieldsUpdate: (changes: any[]) => changes } },
        data: {
            update: vi.fn(async (changes: any[]) =>
                changes.forEach((c) => Object.assign(parts[c.index]!, c.changes)),
            ),
        },
    };
    parts.forEach((p) => ((p as any).structure = logic.body.structure));
    actor.logic = logic;
    port.actors.set(actor.uuid, actor);
    return { actor, logic, records, items, parts };
}
let source: ReturnType<typeof participant>, target: ReturnType<typeof participant>;
const scope: any = { scope: { offerId: "trial", targetUuid: "Actor.target" } };
function offer(settled = false) {
    target.records.set("strengthTrialOffers.trial", {
        id: "trial",
        initiatorUuid: source.actor.uuid,
        initiatorUserId: "source-owner",
        targetUuid: target.actor.uuid,
        targetUserId: "target-owner",
        mode: {},
        targetPartCode: "left",
        availableTA: 0,
        status: settled ? "settled" : "offered",
        ...(settled ?
            {
                settled: {
                    targetPartCode: "left",
                    technique: "grab",
                    choice: { partCodes: ["right"], impactTacticalAdvantages: 0 },
                    outcome: { initiatorWins: true },
                },
            }
        :   {}),
    });
}
function gear(id: string, containerId: string | null = null) {
    const data = { _id: id, name: id, type: "miscgear", system: { containerId, isCarried: true } };
    target.items.set(id, {
        id,
        name: id,
        system: data.system,
        toObject: () => structuredClone(data),
    });
}
beforeEach(() => {
    vi.clearAllMocks();
    port.actors.clear();
    port.seq = 0;
    port.user = "source-owner";
    source = participant("source");
    target = participant("target");
    port.dialog.mockResolvedValue({
        data: { firstHand: "right", targetPart: "left", impactTA: 0 },
    });
    port.die.mockReturnValue(4);
    port.mode = {
        isMelee: true,
        shortcode: "grab",
        traits: { strRoll: true, take: true },
        parent: { actor: source.actor, data: { impairedByRoles: ["hand"] } },
    };
});
describe("Grab offer struck-part resolution", () => {
    function exchange(aimBodyPartCode = "left", spread = 0) {
        return {
            attackerLandsBlow: true,
            attackResult: {
                token: { actor: source.actor },
                mode: port.mode,
                speaker: { userId: "source-owner" },
                aimBodyPartCode,
                spread,
            },
            defendResult: { token: { actor: target.actor } },
            tacticalAdvantages: { side: "attacker", count: 2 },
        } as any;
    }
    it("locks the actual scattered struck part before presenting choices", async () => {
        const aimZone = vi.fn(() => ({
            isMiss: false,
            location: { bodyPart: { shortcode: "right" } },
        }));
        target.logic.body.structure.aimZone = aimZone;
        target.logic.body.structure.maxZoneNumber = 10;
        (target.parts[0] as any).zone = { zoneNumbers: [3] };
        await offerStrengthTrial(exchange("left", 4), {} as any);
        expect(aimZone).toHaveBeenCalledWith({ targetZoneNumber: 3, zoneDie: 4 });
        expect([...target.records.values()][0].targetPartCode).toBe("right");
        expect(source.actor.setFlag).not.toHaveBeenCalled();
    });
    it.each([
        ["left", 0, 3, 1],
        ["", 4, 1, 10],
    ])(
        "uses aimed or whole-body zone bounds (%s)",
        async (aim, spread, targetZoneNumber, zoneDie) => {
            target.logic.body.structure.aimZone = vi.fn(() => ({
                isMiss: false,
                location: { bodyPart: target.parts[0] },
            }));
            target.logic.body.structure.maxZoneNumber = 10;
            (target.parts[0] as any).zone = { zoneNumbers: [3] };
            await offerStrengthTrial(exchange(aim as string, spread as number), {} as any);
            expect(target.logic.body.structure.aimZone).toHaveBeenCalledWith({
                targetZoneNumber,
                zoneDie,
            });
        },
    );
    it("a scatter miss creates no trial offer or card", async () => {
        target.logic.body.structure.aimZone = vi.fn(() => ({ isMiss: true }));
        (target.parts[0] as any).zone = { zoneNumbers: [3] };
        await offerStrengthTrial(exchange(), {} as any);
        expect(target.actor.setFlag).not.toHaveBeenCalled();
        expect(port.card).not.toHaveBeenCalled();
    });
});
describe("participant-owned Strength Trial documents", () => {
    it("an explicit take weapon can commit the hand gripping its carrier without anatomical roles", async () => {
        offer();
        port.mode.shortcode = "disarm";
        port.mode.parent = {
            actor: source.actor,
            item: { id: "carrier" },
            data: { kind: "weapongear" },
        };
        port.mode.traits = { strRoll: true, take: true };
        source.parts[0]!.heldItemId = "other";
        source.parts[1]!.heldItemId = "carrier";
        const result = await beginStrengthTrial(source.logic, scope);
        expect(result?.choice.partCodes).toEqual(["right"]);
        expect(result?.technique).toBe("grab");
        expect(source.actor.setFlag).toHaveBeenCalledTimes(1);
    });

    it("a Grab technique offers only a Grab", async () => {
        offer();
        port.mode.traits = { strRoll: true, take: true };
        const result = await beginStrengthTrial(source.logic, scope);
        expect(Object.keys(port.dialog.mock.calls[0]![0].data).sort()).toEqual([
            "availableTA",
            "parts",
            "targetParts",
        ]);
        expect(result?.technique).toBe("grab");
    });

    it("a Hold technique offers only a Hold", async () => {
        offer();
        port.mode.shortcode = "hold";
        port.mode.traits = { strRoll: true, hold: true };
        const result = await beginStrengthTrial(source.logic, scope);
        expect(Object.keys(port.dialog.mock.calls[0]![0].data).sort()).toEqual([
            "availableTA",
            "parts",
            "targetParts",
        ]);
        expect(result?.technique).toBe("hold");
    });

    it.each([
        ["grab", { take: true }],
        ["hold", { hold: true }],
    ])("a %s technique needs a free hand of its own", async (shortcode, trait) => {
        offer();
        port.mode.shortcode = shortcode;
        port.mode.traits = { strRoll: true, ...trait };
        source.parts[1]!.heldItemId = "dagger";
        await expect(beginStrengthTrial(source.logic, scope)).rejects.toThrow("usable free hands");
        expect(port.dialog.mock.calls[0]![0].data.parts).toEqual([{ code: "left", name: "left" }]);
    });

    it("an entangling weapon's Hold offers only Hold through the hand wielding it", async () => {
        offer();
        port.mode.shortcode = "lash-hold";
        port.mode.parent = {
            actor: source.actor,
            item: { id: "whip" },
            data: { kind: "weapongear" },
        };
        port.mode.traits = { strRoll: true, hold: true, take: false };
        source.parts[0]!.heldItemId = "other";
        source.parts[1]!.heldItemId = "whip";
        const result = await beginStrengthTrial(source.logic, scope);
        expect(result?.technique).toBe("hold");
        expect(result?.choice).toMatchObject({ partCodes: ["right"] });
    });

    it("a mode with both hold and take traits commits a Hold", async () => {
        offer();
        port.mode.traits = { strRoll: true, take: true, hold: true };
        const result = await beginStrengthTrial(source.logic, scope);
        expect(result?.technique).toBe("hold");
    });

    it.each(["grab", "hold"])(
        "a %s category with no trait commits that technique",
        async (category) => {
            offer();
            port.mode.shortcode = "";
            port.mode.weaponCategory = category;
            port.mode.traits = { strRoll: true };
            const result = await beginStrengthTrial(source.logic, scope);
            expect(result?.technique).toBe(category);
        },
    );

    it("reposts a committed winning effect card after chat failure without rerolling", async () => {
        offer();
        source.logic.getItemLogic = () => ({ score: { effective: 30 } });
        await beginStrengthTrial(source.logic, scope);
        port.user = "target-owner";
        port.card.mockRejectedValueOnce(new Error("ChatMessage create failed"));
        await expect(respondStrengthTrial(target.logic, scope)).rejects.toThrow(
            "ChatMessage create failed",
        );
        const committed = structuredClone(target.records.get("strengthTrialOffers.trial").settled);
        port.card.mockClear();
        port.dialog.mockClear();
        port.die.mockClear();
        const retried = await respondStrengthTrial(target.logic, scope);
        expect(retried).toEqual(committed);
        expect(port.die).not.toHaveBeenCalled();
        expect(port.dialog).not.toHaveBeenCalled();
        expect(port.card).toHaveBeenCalledTimes(1);
        expect(port.card.mock.lastCall?.[1].buttons).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    action: "releaseGrab",
                    handlerUuid: target.actor.uuid,
                }),
            ]),
        );
    });
    it("rejects a changed canonical pending request after target confirmation", async () => {
        offer();
        await beginStrengthTrial(source.logic, scope);
        port.user = "target-owner";
        port.die.mockClear();
        port.dialog.mockImplementationOnce(async () => {
            const pending = structuredClone(source.records.get("strengthTrials.trial"));
            pending.choice.partCodes = ["different-hand"];
            source.records.set("strengthTrials.trial", pending);
            return { data: {} };
        });
        await respondStrengthTrial(target.logic, scope).catch(() => undefined);
        expect(port.die).not.toHaveBeenCalled();
        expect(target.actor.setFlag).not.toHaveBeenCalled();
        expect(target.records.get("strengthTrialOffers.trial").status).toBe("offered");
    });
    it("rejects an offer revoked while initiator chooses hands", async () => {
        offer();
        port.dialog.mockImplementationOnce(async () => {
            target.records.delete("strengthTrialOffers.trial");
            return {
                data: { firstHand: "right", targetPart: "left", impactTA: 0 },
            };
        });
        await beginStrengthTrial(source.logic, scope).catch(() => undefined);
        expect(port.die).not.toHaveBeenCalled();
        expect(source.actor.setFlag).not.toHaveBeenCalled();
    });
    it.each([
        ["take", "grab", "hold"],
        ["hold", "hold", "grab"],
    ])("a %s mode commits a %s whatever the dialog submits", async (trait, technique, forged) => {
        offer();
        port.mode.shortcode = technique;
        port.mode.traits = { strRoll: true, [trait]: true };
        port.dialog.mockResolvedValueOnce({
            data: {
                technique: forged,
                firstHand: "right",
                targetPart: "left",
                impactTA: 0,
            },
        });
        const result = await beginStrengthTrial(source.logic, scope);
        expect(result?.technique).toBe(technique);
    });

    it.each([
        ["rarm", "", 0, [-2]],
        ["larm", "", 0, [-2, -3]],
        ["larm", "rarm", 2, [8]],
    ])(
        "commits selected-hand and explicitly spent TA math (%s/%s)",
        async (firstHand, secondHand, impactTA, values) => {
            offer();
            source.parts[0]!.shortcode = "larm";
            source.parts[1]!.shortcode = "rarm";
            target.records.get("strengthTrialOffers.trial").availableTA = 2;
            port.mode.traits.impTA = 4;
            port.dialog.mockResolvedValueOnce({
                data: { firstHand, secondHand, impactTA, targetPart: "left" },
            });
            const result = await beginStrengthTrial(source.logic, scope);
            expect(result?.initiator.modifiers?.map((d) => d.value)).toEqual(values);
            expect(result?.choice.impactTacticalAdvantages).toBe(impactTA);
        },
    );

    it("initiator writes only its own committed roll and retries without rerolling", async () => {
        offer();
        await beginStrengthTrial(source.logic, scope);
        await beginStrengthTrial(source.logic, scope);
        expect(port.die).toHaveBeenCalledTimes(1);
        expect(source.actor.setFlag).toHaveBeenCalledTimes(1);
        expect(target.actor.setFlag).not.toHaveBeenCalled();
    });
    it.each(["unbound-owner", "target-owner"])(
        "rejects %s before any dialog, die or write",
        async (user) => {
            offer();
            port.user = user;
            await beginStrengthTrial(source.logic, scope);
            expect(port.dialog).not.toHaveBeenCalled();
            expect(port.die).not.toHaveBeenCalled();
            expect(source.actor.setFlag).not.toHaveBeenCalled();
        },
    );
    it("rejects an unowned initiator and a wrong actor", async () => {
        offer();
        source.actor.isOwner = false;
        await beginStrengthTrial(source.logic, scope);
        await beginStrengthTrial(target.logic, scope);
        expect(port.dialog).not.toHaveBeenCalled();
    });
    it("rejects stale target identity and occupied selected hands", async () => {
        offer();
        await beginStrengthTrial(source.logic, {
            scope: { offerId: "trial", targetUuid: "Actor.missing" },
        } as any);
        source.parts[1]!.heldItemId = "occupied";
        await expect(beginStrengthTrial(source.logic, scope)).rejects.toThrow("usable free hands");
        expect(port.die).not.toHaveBeenCalled();
    });
    it("the addressed target settles a losing trial once and offers no effect", async () => {
        offer();
        await beginStrengthTrial(source.logic, scope);
        port.user = "target-owner";
        target.logic.getItemLogic = () => ({ score: { effective: 99 } });
        const first = await respondStrengthTrial(target.logic, scope);
        const second = await respondStrengthTrial(target.logic, scope);
        expect(first?.outcome.initiatorWins).toBe(false);
        expect(second).toEqual(first);
        expect(port.die).toHaveBeenCalledTimes(2);
        expect(target.actor.setFlag).toHaveBeenCalledTimes(1);
        expect(source.actor.setFlag).toHaveBeenCalledTimes(1);
        expect(port.card.mock.lastCall?.[1].buttons).toBeUndefined();
    });
    it("rejects another controller answering even when both actors are owned", async () => {
        offer();
        await beginStrengthTrial(source.logic, scope);
        port.dialog.mockClear();
        await respondStrengthTrial(target.logic, scope);
        expect(port.dialog).not.toHaveBeenCalled();
        expect(target.actor.setFlag).not.toHaveBeenCalled();
    });
});
describe("Grab escrow and inventory ownership", () => {
    it("refuses a fixed-ID collision before mutating inventory, body, or completion flags", async () => {
        offer(true);
        gear("sword");
        target.parts[0]!.heldItemId = "sword";
        port.user = "target-owner";
        await releaseGrab(target.logic, scope);
        const escrow = target.records.get("strengthTrialOffers.trial").grab;
        source.items.set(escrow.rootId, {
            id: escrow.rootId,
            system: { isCarried: true },
            getFlag: () => ({ offerId: "another-transfer" }),
        });
        port.user = "source-owner";
        await expect(acceptGrab(source.logic, scope)).rejects.toThrow(
            "Grab destination id belongs to another item",
        );
        expect(source.actor.createEmbeddedDocuments).not.toHaveBeenCalled();
        expect(source.actor.updateEmbeddedDocuments).not.toHaveBeenCalled();
        expect(source.logic.data.update).not.toHaveBeenCalled();
        expect(source.actor.setFlag).not.toHaveBeenCalled();
    });
    it.each([true, false])(
        "clears an immobilized retry grip and chooses available hand (%s)",
        async (hasFreeHand) => {
            offer(true);
            gear("sword");
            target.parts[0]!.heldItemId = "sword";
            port.user = "target-owner";
            await releaseGrab(target.logic, scope);
            const escrow = target.records.get("strengthTrialOffers.trial").grab;
            source.items.set(escrow.rootId, destinationDocument(structuredClone(escrow.items[0])));
            source.items.get(escrow.rootId).system.isCarried = true;
            source.parts[0]!.heldItemId = escrow.rootId;
            source.parts[0]!.immobilized = true;
            if (!hasFreeHand) source.parts[1]!.heldItemId = "other";
            port.user = "source-owner";
            await acceptGrab(source.logic, scope);
            expect(source.parts[0]!.heldItemId).toBeNull();
            expect(source.parts[1]!.heldItemId).toBe(hasFreeHand ? escrow.rootId : "other");
            expect(source.items.get(escrow.rootId).system.isCarried).toBe(hasFreeHand);
            expect(source.actor.createEmbeddedDocuments).not.toHaveBeenCalled();
        },
    );

    it("moves a container subtree, releases both grips, and retries with fixed IDs", async () => {
        offer(true);
        gear("bag");
        gear("child", "bag");
        gear("grandchild", "child");
        target.parts.forEach((p) => (p.heldItemId = "bag"));
        port.user = "target-owner";
        await releaseGrab(target.logic, scope);
        await releaseGrab(target.logic, scope);
        expect(target.items.size).toBe(0);
        expect(target.parts.map((p) => p.heldItemId)).toEqual([null, null]);
        expect(source.actor.setFlag).not.toHaveBeenCalled();
        const escrow = target.records.get("strengthTrialOffers.trial").grab;
        expect(escrow.items).toHaveLength(3);
        expect(escrow.items[1].system.containerId).toBe(escrow.rootId);
        port.user = "source-owner";
        await acceptGrab(source.logic, scope);
        await acceptGrab(source.logic, scope);
        expect(source.items.size).toBe(3);
        expect(source.actor.createEmbeddedDocuments).toHaveBeenCalledTimes(1);
        expect(source.actor.createEmbeddedDocuments.mock.calls[0]![2].keepId).toBe(true);
        expect(source.parts[0]!.heldItemId).toBe(escrow.rootId);
        expect(target.actor.setFlag).toHaveBeenCalledTimes(2);
    });
    it("empty struck hand cannot steal an item held elsewhere", async () => {
        offer(true);
        gear("sword");
        target.parts[1]!.heldItemId = "sword";
        port.user = "target-owner";
        await releaseGrab(target.logic, scope);
        expect(target.items.size).toBe(1);
        expect(port.dialog).not.toHaveBeenCalled();
    });
    it.each(["full", "immobilized"])(
        "a %s taker receives the item uncarried without an invalid grip",
        async (kind) => {
            offer(true);
            gear("sword");
            target.parts[0]!.heldItemId = "sword";
            port.user = "target-owner";
            await releaseGrab(target.logic, scope);
            source.parts.forEach((p) => {
                if (kind === "full") p.heldItemId = "occupied";
                else p.immobilized = true;
            });
            port.user = "source-owner";
            await acceptGrab(source.logic, scope);
            const done = source.records.get("grabAccepted.trial");
            expect(done.held).toBe(false);
            expect(source.items.get(done.itemId).system.isCarried).toBe(false);
            expect(source.logic.data.update).not.toHaveBeenCalled();
        },
    );
    it("rejects release and acceptance by the other participant controller", async () => {
        offer(true);
        gear("sword");
        target.parts[0]!.heldItemId = "sword";
        await releaseGrab(target.logic, scope);
        expect(target.actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
        port.user = "target-owner";
        await releaseGrab(target.logic, scope);
        await acceptGrab(source.logic, scope);
        expect(source.actor.createEmbeddedDocuments).not.toHaveBeenCalled();
    });
    it.each([false, true])(
        "checks all surviving originals before a partial-delete retry (replacement=%s)",
        async (replacement) => {
            offer(true);
            gear("bag");
            gear("child", "bag");
            target.parts[0]!.heldItemId = "bag";
            port.user = "target-owner";
            target.actor.deleteEmbeddedDocuments.mockImplementationOnce(async () => {
                target.items.delete("bag");
                throw new Error("interrupted delete");
            });
            await expect(releaseGrab(target.logic, scope)).rejects.toThrow("interrupted delete");
            expect(target.records.get("strengthTrialOffers.trial").grab.status).toBe("prepared");
            target.logic.data.update.mockClear();
            target.actor.deleteEmbeddedDocuments.mockClear();
            if (replacement) {
                gear("bag");
                target.items.get("bag").system.containerId = "unrelated";
                target.parts[1]!.heldItemId = "bag";
                await expect(releaseGrab(target.logic, scope)).rejects.toThrow(
                    "changed or was replaced",
                );
                expect(target.logic.data.update).not.toHaveBeenCalled();
                expect(target.actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
                expect(target.parts[1]!.heldItemId).toBe("bag");
                expect(target.items.size).toBe(2);
            } else {
                await releaseGrab(target.logic, scope);
                expect(target.actor.deleteEmbeddedDocuments).toHaveBeenCalledWith("Item", [
                    "child",
                ]);
                expect(target.items.size).toBe(0);
                expect(target.records.get("strengthTrialOffers.trial").grab.status).toBe(
                    "released",
                );
            }
        },
    );
    it("resumes a partial destination create with the same IDs", async () => {
        offer(true);
        gear("bag");
        gear("child", "bag");
        target.parts[0]!.heldItemId = "bag";
        port.user = "target-owner";
        await releaseGrab(target.logic, scope);
        const escrow = target.records.get("strengthTrialOffers.trial").grab;
        port.user = "source-owner";
        source.actor.createEmbeddedDocuments.mockImplementationOnce(
            async (_: string, data: any[]) => {
                source.items.set(data[0]._id, destinationDocument(data[0]));
                throw new Error("interrupted create");
            },
        );
        await expect(acceptGrab(source.logic, scope)).rejects.toThrow("interrupted create");
        await acceptGrab(source.logic, scope);
        expect(source.items.size).toBe(2);
        expect(
            source.actor.createEmbeddedDocuments.mock.calls[1]![1].map((d: any) => d._id),
        ).toEqual([escrow.items[1]._id]);
    });
    it("revalidates the target grip after the release confirmation", async () => {
        offer(true);
        gear("sword");
        target.parts[0]!.heldItemId = "sword";
        port.user = "target-owner";
        port.dialog.mockImplementationOnce(async () => {
            target.parts[0]!.heldItemId = null;
            return { data: {} };
        });
        await releaseGrab(target.logic, scope);
        expect(target.actor.deleteEmbeddedDocuments).not.toHaveBeenCalled();
        expect(target.actor.setFlag).not.toHaveBeenCalled();
    });
});
