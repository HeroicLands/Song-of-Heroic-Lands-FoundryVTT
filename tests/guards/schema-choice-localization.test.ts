/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const localizedChoiceFields = [
    ["templates/item/affliction-properties.hbs", "transmission"],
    ["templates/item/affliction-properties.hbs", "outcome"],
    ["templates/item/concoctiongear-properties.hbs", "potency"],
] as const;

describe("schema choice labels in item property forms", () => {
    it.each(localizedChoiceFields)("localizes %s field %s", (templatePath, field) => {
        const template = readFileSync(templatePath, "utf8");
        const formGroup = template.match(
            new RegExp(String.raw`\{\{formGroup fields\.${field}\b[^}]*\}\}`),
        )?.[0];

        expect(formGroup, `formGroup for ${field} should exist in ${templatePath}`).toBeDefined();
        expect(formGroup).toMatch(/\blocalize=true\b/);
    });
});
