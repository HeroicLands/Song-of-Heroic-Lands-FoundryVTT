/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { execFileSync } from "node:child_process";
import path from "node:path";

const ROOT = path.join(import.meta.dirname, "..");

/**
 * Generates `build/schema.json` before the suite. It is regenerated on every
 * run rather than reused, because the schema depends on the installed
 * package-build as well as on `src/`, and a stale copy would pass tests
 * against field sets that no longer exist.
 */
export default function setup(): void {
    execFileSync("npm", ["run", "--silent", "build:schema"], {
        cwd: ROOT,
        stdio: "inherit",
    });
}
