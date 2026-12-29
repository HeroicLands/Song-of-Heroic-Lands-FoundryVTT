/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Fail if the committed `assets/content/Dev_Docs/reference/type-catalog.md`
 * is out of date with the code. The catalog is generated (from the kind enums,
 * `lang/en.json`, and each Logic class's TSDoc) yet tracked in git because
 * notes link to it; this guard — wired into `npm run lint` — keeps the
 * committed copy current. Regenerate with `npm run docs:catalog` and commit
 * the result.
 */

import fs from "fs";
import { emitDiagnostic } from "@heroiclands/package-build/engine/diagnostics";
import path from "path";
import { buildTypeCatalog } from "./build-type-catalog.mjs";
import { formatGenerated } from "./format-generated.mjs";

const OUT = path.resolve("assets/content/Dev_Docs/reference/type-catalog.md");
const rel = path.relative(process.cwd(), OUT);

const { md, warnings } = buildTypeCatalog();
for (const w of warnings) {
    emitDiagnostic({ file: rel, severity: "warning", message: w });
}

const current = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
// Compare against what the writer would actually produce: `docs:catalog` runs
// the builder's output through Prettier, so comparing the raw output here would
// report every up-to-date file as stale.
const expected = await formatGenerated(md, OUT);
if (current !== expected) {
    // Staleness is a property of the whole generated file, so there is no
    // line to name.
    emitDiagnostic({
        file: rel,
        severity: "error",
        message:
            "out of date with the code — run `npm run docs:catalog` and " +
            "commit the regenerated file",
    });
    process.exit(1);
}

console.log(`✓ ${rel} is up to date.`);
