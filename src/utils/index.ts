/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Namespace barrel — hand-maintained. `npm run lint` (check-ns-barrels)
// verifies every sibling module and subfolder here is re-exported.

/** Collection types — SohlArray, SohlMap, and SohlSet. */
export * as collection from "./collection";

export * from "./Itr";
export * from "./constants";
export * from "./asset-rewrite";
export * from "./description-link";
export * from "./handlebars-helpers";
export * from "./helpers";
export * from "./kindRegistry";
export * from "./missing-reference";
export * from "./types";
