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

/**
 * The real FoundryHelpers UUID resolvers, imported by relative path (the
 * `@src/core/FoundryHelpers` alias points at the test mock). A stored UUID
 * that is dangling, malformed, or names a compendium's embedded document
 * resolves to `undefined` instead of throwing.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    fvttActorByRef,
    fvttExecuteMacro,
    fvttLogicFromUuid,
    fvttLogicFromUuidSync,
    fvttResolveUuid,
    fvttResolveUuidAsync,
} from "../../../src/core/FoundryHelpers";
import { clearMissingReferenceWarnings } from "@src/utils/missing-reference";

beforeEach(() => {
    clearMissingReferenceWarnings();
    vi.spyOn(sohl.log, "warn");
    vi.spyOn(sohl.log, "uiWarn");
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe("synchronous UUID resolution", () => {
    it("asks Foundry not to throw for a document it cannot return synchronously", () => {
        const fromUuidSync = vi.fn(() => null);
        vi.stubGlobal("fromUuidSync", fromUuidSync);
        expect(fvttResolveUuid("Compendium.p.c.Actor.a.Item.i")).toBeUndefined();
        expect(fromUuidSync).toHaveBeenCalledWith("Compendium.p.c.Actor.a.Item.i", {
            strict: false,
        });
    });

    it("resolves a malformed UUID that makes Foundry throw to undefined", () => {
        vi.stubGlobal(
            "fromUuidSync",
            vi.fn(() => {
                throw new Error("Bogus is not an embedded document");
            }),
        );
        expect(fvttResolveUuid("Actor.a.Bogus.b")).toBeUndefined();
        expect(fvttLogicFromUuidSync("Actor.a.Bogus.b")).toBeUndefined();
        expect(fvttActorByRef("Actor.a.Bogus.b")).toBeUndefined();
    });

    it("returns the logic of a document that resolves", () => {
        const logic = { kind: "skill" };
        vi.stubGlobal(
            "fromUuidSync",
            vi.fn(() => ({ logic })),
        );
        expect(fvttLogicFromUuidSync("Item.x")).toBe(logic);
    });
});

describe("asynchronous UUID resolution", () => {
    it("resolves a UUID that makes Foundry reject to undefined", async () => {
        vi.stubGlobal(
            "fromUuid",
            vi.fn(async () => {
                throw new Error("Bogus is not an embedded document");
            }),
        );
        await expect(fvttResolveUuidAsync("Actor.a.Bogus.b")).resolves.toBeUndefined();
        await expect(fvttLogicFromUuid("Actor.a.Bogus.b")).resolves.toBeUndefined();
    });
});

describe("running a script action's macro", () => {
    it("shows one notice naming a missing macro and runs nothing", async () => {
        vi.stubGlobal(
            "fromUuid",
            vi.fn(async () => null),
        );
        await expect(fvttExecuteMacro("Macro.gone", {})).resolves.toBeUndefined();
        await fvttExecuteMacro("Macro.gone", {});
        expect(sohl.log.uiWarn).toHaveBeenCalledTimes(1);
        expect(sohl.log.uiWarn).toHaveBeenCalledWith(
            "SOHL.MissingReference.warningNoOwner",
            expect.objectContaining({ ref: "Macro.gone" }),
        );
    });
});
