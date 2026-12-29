// This file is part of HeroicLands.
// Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
// SPDX-License-Identifier: GPL-3.0-or-later

import { describe, it, expect } from "vitest";
import {
    planMigrations,
    migrateDocumentSource,
    resolveFromVersion,
    SOHL_MIGRATIONS,
    type MigrationSource,
    type MigrationStep,
} from "@src/entity/migration/MigrationRegistry";
import { compareVersions } from "@src/entity/migration/version";

/** A few synthetic steps to exercise the planner/folder without real migrations. */
const STEPS: MigrationStep[] = [
    {
        version: "0.5.0",
        description: "rename foo → bar on skills",
        migrators: {
            Item: (src) =>
                src.type === "skill" ? { "system.bar": (src.system as any)?.foo ?? 0 } : undefined,
        },
    },
    {
        version: "0.6.0",
        description: "default actor biography",
        migrators: {
            Actor: () => ({ "system.bio": "" }),
        },
    },
    {
        version: "0.7.0",
        description: "effect tweak",
        migrators: {
            ActiveEffect: () => ({ "system.migrated": true }),
        },
    },
];

describe("planMigrations", () => {
    it("returns steps with from < version <= to, sorted ascending", () => {
        const plan = planMigrations("0.5.0", "0.7.0", STEPS);
        expect(plan.map((s) => s.version)).toEqual(["0.6.0", "0.7.0"]);
    });

    it("excludes the from-version itself (exclusive lower bound)", () => {
        const plan = planMigrations("0.6.0", "0.7.0", STEPS);
        expect(plan.map((s) => s.version)).toEqual(["0.7.0"]);
    });

    it("includes the to-version itself (inclusive upper bound)", () => {
        const plan = planMigrations("0.4.0", "0.6.0", STEPS);
        expect(plan.map((s) => s.version)).toEqual(["0.5.0", "0.6.0"]);
    });

    it("treats an empty from-version as 0.0.0 (runs everything up to to)", () => {
        const plan = planMigrations("", "0.7.0", STEPS);
        expect(plan.map((s) => s.version)).toEqual(["0.5.0", "0.6.0", "0.7.0"]);
    });

    it("returns nothing when already current", () => {
        expect(planMigrations("0.7.0", "0.7.0", STEPS)).toEqual([]);
    });

    it("returns nothing for an empty target version", () => {
        expect(planMigrations("0.5.0", "", STEPS)).toEqual([]);
    });

    it("sorts out-of-order registrations by version", () => {
        const unordered = [STEPS[2], STEPS[0], STEPS[1]];
        const plan = planMigrations("", "0.7.0", unordered);
        expect(plan.map((s) => s.version)).toEqual(["0.5.0", "0.6.0", "0.7.0"]);
    });
});

describe("migrateDocumentSource", () => {
    it("returns an empty object when no step targets the document kind", () => {
        const plan = planMigrations("", "0.7.0", STEPS);
        // No step has a Scene migrator.
        expect(migrateDocumentSource({ type: "base" }, "Scene", plan)).toEqual({});
    });

    it("applies the matching kind's migrator and returns its update payload", () => {
        const plan = planMigrations("", "0.7.0", STEPS);
        const update = migrateDocumentSource({ type: "skill", system: { foo: 42 } }, "Item", plan);
        expect(update).toEqual({ "system.bar": 42 });
    });

    it("skips a migrator whose predicate returns undefined (no-op)", () => {
        const plan = planMigrations("", "0.7.0", STEPS);
        // A non-skill item: the only Item migrator returns undefined.
        expect(migrateDocumentSource({ type: "weapongear" }, "Item", plan)).toEqual({});
    });

    it("merges updates across steps in order, later steps winning on collisions", () => {
        const chained: MigrationStep[] = [
            {
                version: "0.5.0",
                description: "a",
                migrators: { Actor: () => ({ "system.a": 1, "system.b": 1 }) },
            },
            {
                version: "0.6.0",
                description: "b",
                migrators: { Actor: () => ({ "system.b": 2 }) },
            },
        ];
        const plan = planMigrations("", "0.6.0", chained);
        expect(migrateDocumentSource({ type: "being" }, "Actor", plan)).toEqual({
            "system.a": 1,
            "system.b": 2,
        });
    });

    it("chains whole-object payloads, so two steps touching `system` compose", () => {
        // Every migrator builds its payload by spreading the system it is handed.
        // Handing each step the untouched source would let the later payload
        // silently discard the earlier step's edit; each step's own field must
        // survive.
        const source: MigrationSource = {
            type: "affiliation",
            system: { shortcode: "gd", society: "Guild" },
        };
        const chained: MigrationStep[] = [
            {
                version: "0.5.0",
                description: "a",
                migrators: {
                    Item: (src) => ({
                        system: { ...src.system, subType: "social" },
                    }),
                },
            },
            {
                version: "0.6.0",
                description: "b",
                migrators: {
                    Item: (src) => ({ system: { ...src.system, level: 3 } }),
                },
            },
        ];
        const plan = planMigrations("", "0.6.0", chained);
        expect(migrateDocumentSource(source, "Item", plan)).toEqual({
            system: {
                shortcode: "gd",
                society: "Guild",
                subType: "social",
                level: 3,
            },
        });
    });

    it("lets the later step win on a field both steps write", () => {
        const chained: MigrationStep[] = [
            {
                version: "0.5.0",
                description: "a",
                migrators: { Item: () => ({ system: { tier: 1 } }) },
            },
            {
                version: "0.6.0",
                description: "b",
                migrators: { Item: () => ({ system: { tier: 2 } }) },
            },
        ];
        const plan = planMigrations("", "0.6.0", chained);
        expect(migrateDocumentSource({ type: "skill" }, "Item", plan)).toEqual({
            system: { tier: 2 },
        });
    });

    it("does not let a later step reinstate a key an earlier one removed", () => {
        // The strip-then-restate shape: step a drops a retired key, step b
        // spreads what it is handed. Chaining means b spreads the *stripped*
        // system, so the key stays gone.
        const chained: MigrationStep[] = [
            {
                version: "0.5.0",
                description: "strip retired",
                migrators: {
                    Item: (src) => {
                        const system = { ...src.system };
                        delete system.retired;
                        return { system };
                    },
                },
            },
            {
                version: "0.6.0",
                description: "stamp tier",
                migrators: {
                    Item: (src) => ({ system: { ...src.system, tier: 2 } }),
                },
            },
        ];
        const plan = planMigrations("", "0.6.0", chained);
        expect(
            migrateDocumentSource(
                { type: "skill", system: { keep: 1, retired: "x" } },
                "Item",
                plan,
            ),
        ).toEqual({ system: { keep: 1, tier: 2 } });
    });

    it("does not feed a dot-path payload forward — it only accumulates", () => {
        // Expanding `system.bar` into the source would need Foundry; a later
        // step still sees the original `system` object.
        const chained: MigrationStep[] = [
            {
                version: "0.5.0",
                description: "dot path",
                migrators: { Item: () => ({ "system.bar": 42 }) },
            },
            {
                version: "0.6.0",
                description: "reads system",
                migrators: {
                    Item: (src) => ({ system: { ...src.system, seen: true } }),
                },
            },
        ];
        const plan = planMigrations("", "0.6.0", chained);
        expect(migrateDocumentSource({ type: "skill", system: { foo: 1 } }, "Item", plan)).toEqual({
            "system.bar": 42,
            system: { foo: 1, seen: true },
        });
    });

    it("replaces rather than chains when a payload is not an object", () => {
        const chained: MigrationStep[] = [
            {
                version: "0.5.0",
                description: "a",
                migrators: { Item: () => ({ system: { tier: 1 } }) },
            },
            {
                version: "0.6.0",
                description: "b",
                migrators: { Item: () => ({ system: null }) },
            },
        ];
        const plan = planMigrations("", "0.6.0", chained);
        expect(migrateDocumentSource({ type: "skill" }, "Item", plan)).toEqual({
            system: null,
        });
    });
});

describe("resolveFromVersion", () => {
    it("uses the stored version verbatim when present", () => {
        expect(resolveFromVersion("0.6.0", "0.7.0", true)).toBe("0.6.0");
        expect(resolveFromVersion("0.6.0", "0.7.0", false)).toBe("0.6.0");
    });

    it("treats an unpopulated world with no stored version as fresh (stamp, run nothing)", () => {
        // from === current → planMigrations yields []
        expect(resolveFromVersion("", "0.7.0", false)).toBe("0.7.0");
    });

    it("treats a populated world with no stored version as legacy (run everything)", () => {
        expect(resolveFromVersion("", "0.7.0", true)).toBe("0.0.0");
    });
});

describe("SOHL_MIGRATIONS", () => {
    it("holds no step below 1.0, when no SoHL world exists to migrate", () => {
        expect(SOHL_MIGRATIONS).toEqual([]);
    });

    it("is frozen so the registry cannot be mutated at runtime", () => {
        expect(Object.isFrozen(SOHL_MIGRATIONS)).toBe(true);
    });

    it("is registered in ascending version order", () => {
        const versions = SOHL_MIGRATIONS.map((s) => s.version);
        expect(versions).toEqual([...versions].sort(compareVersions));
    });

    it("describes every step", () => {
        for (const step of SOHL_MIGRATIONS) {
            expect(step.version).toMatch(/^\d+\.\d+\.\d+/);
            expect(step.description.length).toBeGreaterThan(0);
        }
    });
});
