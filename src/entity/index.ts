/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Namespace barrel — hand-maintained. `npm run lint` (check-ns-barrels)
// verifies every sibling module and subfolder here is re-exported.

/** The action model — SohlAction and its execution context. */
export * as action from "./action";
/** Archetype discovery — the Foundry-free rules behind the Create-dialog archetype picker. */
export * as archetype from "./archetype";
/** Body modeling — structure, parts, locations, armor aggregation, and injury resolution. */
export * as body from "./body";
/** The event queue and event triggers. */
export * as event from "./event";
/** SafeExpression — the sandboxed expression evaluator and its helper registry. */
export * as expr from "./expr";
/** The version-keyed world-migration model — the Foundry-free registry, planner, and per-source folder behind the migration runner. */
export * as migration from "./migration";
/** The calculation pipeline — value and mastery-level modifiers and deltas. */
export * as modifier from "./modifier";
/** Seedable, Foundry-free PRNGs — the reproducible RNG streams backing dice and hit-location selection (`sohl.entity.random.*`, `sohl.random`). */
export * as random from "./random";
/** Movement helpers. */
/** Test and combat result objects — success / opposed tests and attack / defend / impact / combat results. */
export * as result from "./result";
/** Dice-roll wrappers. */
export * as roll from "./roll";
/** Strike modes — the melee and missile attack profiles on a weapon. */
export * as strikemode from "./strikemode";
/** The guided-tour gate model — the Foundry-free step-kind and disable-Next logic backing `SohlTour`. */
export * as tour from "./tour";

export * from "./SohlEntity";
export * from "./entityRegistry";
export * from "./registry";
