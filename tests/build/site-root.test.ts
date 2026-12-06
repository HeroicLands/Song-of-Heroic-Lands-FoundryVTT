/*
 * This file is part of the Song of Heroic Lands (SoHL) system for Foundry VTT.
 * Copyright (c) 2024-2026 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { describe, it, expect } from "vitest";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { SITE_ORIGIN } from "../../utils/build-site.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const scripts: Record<string, string> = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
).scripts;

/**
 * Public site builds select the public root. The toolchain's default root is
 * internal, so the script that runs `package-build site build` names the
 * public root itself.
 */
describe("public site build root", () => {
    it("build:kb passes --root heroiclands.org to the site build command", () => {
        const steps = scripts["build:kb"].split("&&").map((s) => s.trim());
        const site = steps.find((s) => s.startsWith("package-build site build"));
        expect(site).toBeDefined();
        const argv = site!.split(/\s+/);
        const i = argv.indexOf("--root");
        expect(i).toBeGreaterThan(-1);
        expect(argv[i + 1]).toBe("heroiclands.org");
    });

    it("build:site reaches the site build only through build:kb", () => {
        expect(scripts["build:site"]).toContain("build:kb");
        expect(scripts["build:site"]).not.toContain("package-build site build");
    });

    it("no script runs the site build without a root", () => {
        for (const [name, cmd] of Object.entries(scripts)) {
            if (!cmd.includes("package-build site build")) continue;
            expect(cmd, name).toContain("--root heroiclands.org");
        }
    });

    it("the assembled site origin is the public www origin", () => {
        expect(SITE_ORIGIN).toBe("https://www.heroiclands.org");
    });
});
