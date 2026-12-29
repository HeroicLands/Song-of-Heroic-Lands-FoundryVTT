// This file is part of HeroicLands.
// Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, it, expect } from "vitest";
import {
    SHORTCODE_PATTERN,
    isValidShortcode,
    sanitizeShortcode,
} from "@src/utils/shortcode-format.mjs";
import { WORLD_HOST_SHORTCODE } from "@src/utils/constants";
import { resolveShortcodeKey } from "@src/utils/helpers";

describe("shortcode-format (the shape rule)", () => {
    describe("isValidShortcode", () => {
        it("accepts lowercase ASCII letters and digits", () => {
            expect(isValidShortcode("bsw")).toBe(true);
            expect(isValidShortcode("bcap")).toBe(true);
            expect(isValidShortcode("sprngld")).toBe(true);
            expect(isValidShortcode("arrow2")).toBe(true);
            expect(isValidShortcode("2h")).toBe(true);
        });

        // A capital is refused. It has to be
        // because the *address* built from a shortcode is lowercased, so `Clb`
        // and `clb` published one address, one `_id` and one URL while the
        // shortcode check saw two distinct keys — an identity collapse nothing
        // reported.
        it("rejects a capital, which reads as a second spelling of one key", () => {
            expect(isValidShortcode("BCap")).toBe(false);
            expect(isValidShortcode("Sprngld")).toBe(false);
            expect(isValidShortcode("A")).toBe(false);
            expect(isValidShortcode("bswD")).toBe(false);
        });

        it("rejects the three keys that violated the rule", () => {
            expect(isValidShortcode("self-pro")).toBe(false);
            expect(isValidShortcode("self-suf")).toBe(false);
            expect(isValidShortcode("B&CFl")).toBe(false);
        });

        it("rejects any other non-alphanumeric character", () => {
            for (const bad of ["a_b", "a b", "a.b", "a/b", "a:b", "a'b", "aé", "a\n"]) {
                expect(isValidShortcode(bad)).toBe(false);
            }
        });

        it("rejects a blank value — presence is a separate question", () => {
            expect(isValidShortcode("")).toBe(false);
            expect(isValidShortcode("   ")).toBe(false);
        });

        it("rejects a non-string", () => {
            expect(isValidShortcode(undefined)).toBe(false);
            expect(isValidShortcode(null)).toBe(false);
            expect(isValidShortcode(42)).toBe(false);
        });

        it("is anchored — a valid substring does not pass a bad whole", () => {
            expect(SHORTCODE_PATTERN.test("ok!")).toBe(false);
            expect(SHORTCODE_PATTERN.test("!ok")).toBe(false);
        });
    });

    describe("sanitizeShortcode", () => {
        it("strips the offending characters and folds to lowercase", () => {
            expect(sanitizeShortcode("self-pro")).toBe("selfpro");
            expect(sanitizeShortcode("self-suf")).toBe("selfsuf");
            expect(sanitizeShortcode("B&CFl")).toBe("bcfl");
        });

        it("leaves an already-valid shortcode untouched", () => {
            expect(sanitizeShortcode("bsw")).toBe("bsw");
            expect(sanitizeShortcode("arrow2")).toBe("arrow2");
        });

        it("folds a capital rather than refusing it", () => {
            expect(sanitizeShortcode("BCap")).toBe("bcap");
        });

        it("returns '' when nothing alphanumeric survives", () => {
            expect(sanitizeShortcode("—")).toBe("");
            expect(sanitizeShortcode("")).toBe("");
            expect(sanitizeShortcode(null)).toBe("");
        });

        it("always yields a valid shortcode or an empty string", () => {
            for (const raw of ["self-pro", "B&CFl", "a b c", "x"]) {
                const out = sanitizeShortcode(raw);
                expect(out === "" || isValidShortcode(out)).toBe(true);
            }
        });

        // A repair keeps an *existing* identity as recognizable as possible,
        // and `(type, shortcode)` is that identity — so a letter that has an
        // ASCII sense must be spelled, not deleted. Dropping the `û` turned
        // `Tabûri` into `Tabri`, which denotes a different entity and stops
        // matching the compendium document it came from.
        it("folds an accented letter rather than deleting it", () => {
            expect(sanitizeShortcode("Tabûri")).toBe("taburi");
            expect(sanitizeShortcode("Kûrbúl")).toBe("kurbul");
            expect(sanitizeShortcode("Nüsvōrroth")).toBe("nusvorroth");
            expect(sanitizeShortcode("café")).toBe("cafe");
        });

        it("spells out a letter that carries no separable mark", () => {
            // Stripping ate the first letter of the name outright.
            expect(sanitizeShortcode("Æthelred")).toBe("aethelred");
            expect(sanitizeShortcode("Þorn")).toBe("thorn");
            expect(sanitizeShortcode("straße")).toBe("strasse");
        });

        it("lowercases, but does not abbreviate or shorten", () => {
            // Case folding is part of the rule; the rest is what keeps
            // the repair distinct from `slugifyShortcode`, which derives a
            // *new* key and abbreviates and reduces it as well.
            expect(sanitizeShortcode("KÛRBÚL")).toBe("kurbul");
            // `slugifyShortcode("Long Sword")` is `longswd`; the repair keeps
            // every letter it was given.
            expect(sanitizeShortcode("Long Sword")).toBe("longsword");
        });

        it("still drops what the fold cannot carry into a letter or digit", () => {
            // A vulgar fraction has no *canonical* decomposition, so nothing
            // spells it; punctuation and spaces go as before.
            expect(sanitizeShortcode("Kûrbúl ¾-Helm")).toBe("kurbulhelm");
            expect(sanitizeShortcode("—")).toBe("");
        });

        it("still yields a valid shortcode or an empty string when folding", () => {
            for (const raw of ["Tabûri", "Æthelred", "Kûrbúl ¾-Helm", "—"]) {
                const out = sanitizeShortcode(raw);
                expect(out === "" || isValidShortcode(out)).toBe(true);
            }
        });
    });

    describe("the create guard applies the repair", () => {
        it("the create guard folds an accented key it was asked to repair", () => {
            expect(
                resolveShortcodeKey("Tabûri", "Tabûri", new Set(), {
                    dedupe: true,
                }),
            ).toEqual({ shortcode: "taburi" });
        });
    });

    describe("the system's own reserved keys", () => {
        it("the world-host shortcode obeys the rule", () => {
            // It is not authored content, but it is written to
            // `system.shortcode` like any other key, so the create guard
            // judges it by the same rule.
            expect(isValidShortcode(WORLD_HOST_SHORTCODE)).toBe(true);
        });

        it("the create guard resolves it rather than refusing it", () => {
            // The exact decision `enforceShortcodeOnCreate` makes for the actor
            // `sohl.worldHost()` creates: a malformed key was refused as
            // `invalid`, which vetoed the create and left `worldHost()`
            // returning `undefined`.
            expect(
                resolveShortcodeKey(WORLD_HOST_SHORTCODE, "World", new Set(), {
                    dedupe: false,
                }),
            ).toEqual({ shortcode: WORLD_HOST_SHORTCODE });
        });
    });
});
