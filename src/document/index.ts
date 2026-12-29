/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Namespace barrel — hand-maintained. `npm run lint` (check-ns-barrels)
// verifies every sibling module and subfolder here is re-exported.

/** The Actor document family — Being, Vehicle, Structure, and Cohort. */
export * as actor from "./actor";
/** Chat-card dispatch and gating for the system's chat messages. */
export * as chat from "./chat";
/** The Combat (encounter) document and its turn / round logic. */
export * as combat from "./combat";
/** The Combatant document, its logic, and configuration hooks. */
export * as combatant from "./combatant";
/** The Active Effect document, data model, sheet, and change-to-delta logic. */
export * as effect from "./effect";
/** The Item document family — skills, traits, gear, afflictions, mysteries, and the rest. */
export * as item from "./item";
/** The scene-region event-trigger RegionBehavior bridge. */
export * as region from "./region";
/** The Scene document, its config, and logic. */
export * as scene from "./scene";
/** The Token document and its logic. */
export * as token from "./token";
