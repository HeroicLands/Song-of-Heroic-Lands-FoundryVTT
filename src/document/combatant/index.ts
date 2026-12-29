/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Namespace barrel — hand-maintained. `npm run lint` (check-ns-barrels)
// verifies every sibling module and subfolder here is re-exported.

/** Foundry-facing combatant classes — document, data model, and sheet. */
export * as foundry from "./foundry";
/** Foundry-free combatant logic. */
export * as logic from "./logic";

export * from "./combatant-config-hooks";
