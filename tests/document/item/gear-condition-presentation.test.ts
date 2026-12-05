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

import { afterEach, describe, expect, it, vi } from "vitest";
import { ITEM_BUILDERS } from "../../../utils/item-builders.mjs";
import { renderTemplateReal } from "@tests/mocks/hbs-helpers";
import { MiscGearLogic } from "@src/document/item/logic/MiscGearLogic";
import { ContainerGearLogic } from "@src/document/item/logic/ContainerGearLogic";
import { makeItemLogic, makeMockActor } from "@tests/mocks/logicHarness";
vi.hoisted(() => {
    (globalThis as any).foundry.applications.api = { DocumentSheetV2: class {} };
});
vi.mock("@src/core/foundry/SohlDataModel", () => ({
    SohlDataModel: { SheetMixin: (base: any) => base },
}));
vi.mock("@src/document/item/foundry/SohlItem", () => ({ SohlItem: class {} }));
import { SohlActorSheetBase } from "@src/document/actor/foundry/SohlActorSheetBase";
import { SohlItemSheetBase } from "@src/document/item/foundry/SohlItemSheetBase";

const gearTypes = Object.entries(ITEM_BUILDERS)
    .filter(([, builder]: any) => builder.fields?.some((f: any) => f.to === "durabilityBase"))
    .map(([type]) => type);
function fixture(type: string, fields: Record<string, unknown> = {}) {
    const logic = makeItemLogic(MiscGearLogic, type, {
        quantity: 1,
        isCarried: true,
        weightBase: 1,
        valueBase: 1,
        qualityBase: -2,
        durabilityBase: 10,
        durabilityValue: null,
        ...fields,
    });
    logic.initialize();
    return logic;
}
function sheet(type: string, logic: any) {
    return renderTemplateReal(`systems/sohl/templates/item/${type}-properties.hbs`, {
        tab: { active: true, group: "sheet" },
        system: logic.data,
        logic,
        fields: Object.fromEntries(
            Object.keys(logic.data).map((key) => [key, { fieldPath: `system.${key}` }]),
        ),
    });
}
afterEach(() => vi.restoreAllMocks());
describe("registered gear condition presentation", () => {
    it("derives all gear types from the declared runtime field surface", () =>
        expect(gearTypes).toHaveLength(6));
    it.each(gearTypes)(
        "%s binds nullable current and shows signed Quality/current/effective max",
        (type) => {
            const logic = fixture(type);
            const html = sheet(type, logic);
            expect(html).toContain(
                'data-helper="clearableNumberInput" data-field="system.durabilityValue" data-value=""',
            );
            expect(html).toContain('class="gear-condition');
            expect(html).toContain("8/8");
            expect(html).toContain("Full");
            expect(html).toContain("-2");
            expect(logic.item.update).not.toHaveBeenCalled();
        },
    );
    it.each([
        [null, "8/8", "Full"],
        [4, "4/8", "Damaged"],
        [0, "0/8", "Destroyed"],
    ])("renders current %s without changing it", (current, display, state) => {
        const logic = fixture("miscgear", { durabilityValue: current });
        const html = sheet("miscgear", logic);
        expect(html).toContain(display as string);
        expect(html).toContain(state as string);
        expect(logic.data.durabilityValue).toBe(current);
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it("renders untracked condition despite positive Quality or explicit current zero", () => {
        const logic = fixture("containergear", {
            durabilityBase: 0,
            qualityBase: 3,
            durabilityValue: 0,
        });
        const html = sheet("containergear", logic);
        expect(html).toContain("Untracked");
        expect(html).not.toContain("Destroyed");
        expect(html).toContain("+3");
    });
    it("shows the minimum tracked maximum for very low intrinsic Quality", () => {
        const logic = fixture("miscgear", { qualityBase: -20 });
        expect(sheet("miscgear", logic)).toContain("1/1");
        expect(logic.item.update).not.toHaveBeenCalled();
    });
    it("renders an effect-adjusted maximum and preserves its tooltip", () => {
        const logic = fixture("weapongear", { durabilityValue: 4 });
        logic.durability.add("Blessing", "Bless", 3);
        expect(sheet("weapongear", logic)).toContain("4/11");
        const row = (SohlActorSheetBase as any)._gearRow(logic.item);
        expect(row.durability).toBe("4/11");
        expect(row.durabilityDeltaLabel).toContain("Bless");
        expect(sheet("weapongear", logic)).toContain("Bless");
    });
    it("prepares identical current/max state for ordinary, cohort and static print rows", () => {
        const logic = fixture("miscgear", { durabilityValue: 4 });
        const row = (SohlActorSheetBase as any)._gearRow(logic.item);
        expect(row.quality).toBe("-2");
        expect(row.durability).toBe("4/8");
        const ordinary = renderTemplateReal("systems/sohl/templates/actor/parts/gear.hbs", {
            onBody: { items: [row] },
            containers: [],
        });
        const shared = renderTemplateReal("systems/sohl/templates/actor/cohort/shared-gear.hbs", {
            sharedGear: [row],
        });
        const printed = renderTemplateReal("systems/sohl/templates/actor/being/print.hbs", {
            hasGear: true,
            gearSections: [{ title: "On Body", items: [row] }],
        });
        for (const html of [ordinary, shared, printed]) {
            expect(html).toContain("4/8");
            expect(html).toContain("Damaged");
        }
    });
    it("warns for a destroyed container while preparing capacity/contents without mutations", async () => {
        const actor = makeMockActor();
        const bag = makeItemLogic(
            ContainerGearLogic,
            "containergear",
            {
                durabilityBase: 8,
                durabilityValue: 0,
                qualityBase: 0,
                maxCapacityBase: 30,
                isCarried: true,
            },
            { actor, id: "bag", name: "Bag" },
        );
        bag.initialize();
        const content = makeItemLogic(
            MiscGearLogic,
            "miscgear",
            { containerId: "bag", weightBase: 2, quantity: 1, isCarried: true },
            { actor, id: "inside", name: "Rope" },
        );
        content.initialize();
        actor.itemTypes = { containergear: [bag.item], miscgear: [content.item] };
        const instance = Object.create(SohlActorSheetBase.prototype);
        Object.defineProperty(instance, "document", { value: actor });
        const ctx = await instance._prepareGearContext({}, {});
        expect(ctx.containers[0].destroyedContainer).toBe(true);
        expect(ctx.containers[0].capacity.max).toBe(30);
        expect(ctx.containers[0].items[0].id).toBe("inside");
        expect(content.data.containerId).toBe("bag");
        expect(renderTemplateReal("systems/sohl/templates/actor/parts/gear.hbs", ctx)).toContain(
            "Container destroyed",
        );
        expect(
            renderTemplateReal("systems/sohl/templates/actor/being/print.hbs", {
                hasGear: true,
                gearSections: ctx.containers,
            }),
        ).toContain("Container destroyed");
        expect(bag.item.update).not.toHaveBeenCalled();
        expect(content.item.update).not.toHaveBeenCalled();
        const shared = renderTemplateReal("systems/sohl/templates/actor/cohort/shared-gear.hbs", {
            sharedGear: [(SohlActorSheetBase as any)._gearRow(bag.item)],
        });
        expect(shared).toContain("Container destroyed");
    });
    it("the existing clear action explicitly persists null rather than zero", async () => {
        const update = vi.fn();
        await (SohlItemSheetBase as any)._onClearField.call({ document: { update } }, undefined, {
            dataset: { fieldPath: "system.durabilityValue" },
        });
        expect(update).toHaveBeenCalledExactlyOnceWith({ "system.durabilityValue": null });
        const logic = fixture("miscgear", { durabilityValue: 0 });
        expect(sheet("miscgear", logic)).toContain(
            'data-field="system.durabilityValue" data-value="0"',
        );
    });
});
