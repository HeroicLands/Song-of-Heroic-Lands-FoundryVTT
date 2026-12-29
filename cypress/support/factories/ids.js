/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Test-isolation primitives.
 *
 * The E2E world is a single persistent LevelDB shared across specs, so isolation
 * is enforced by test code: every world-level document a spec creates is named
 * with a per-run tag, and `cleanupWorld()` deletes exactly the tagged documents.
 * `RUN_TAG` is unique per spec file per run, so even a crashed spec that skips its
 * `afterEach` leaves artifacts a later `before` sweep (matching the broader
 * `isE2EArtifact` predicate) can still reclaim.
 */

/** Unique per spec-file, per run. Prefixes every world-level document's name. */
export const RUN_TAG = `e2e-${Cypress.spec?.name ?? "spec"}-${Date.now()}`;

/** Prefix a display name with this run's tag. */
export const tagName = (name) => `[${RUN_TAG}] ${name}`;

/** True if `doc`'s name carries THIS run's tag. */
export const isTagged = (doc) => (doc?.name ?? "").startsWith(`[${RUN_TAG}]`);

/** True if `doc`'s name carries ANY E2E run's tag (for defensive cross-run cleanup). */
export const isE2EArtifact = (doc) => /^\[e2e-/.test(doc?.name ?? "");
