/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Namespace barrel — hand-maintained. `npm run lint` (check-ns-barrels)
// verifies every sibling module and subfolder here is re-exported.

/** Foundry-coupled UI classes: the settings and manager apps, the context menu, and the {@link SohlTour} guided-tour base class. */
export * as foundry from "./foundry";
/** Foundry-free view logic backing the apps. */
export * as logic from "./logic";
