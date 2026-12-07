/*
 * This file is part of the Song of Heroic Lands (SoHL) system for Foundry VTT.
 * Copyright (c) 2024-2026 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * The Strength Trial dialogs a Grab or a Hold opens, rendered from the real
 * templates: each technique's dialog reads for that technique alone.
 */

import { describe, it, expect } from "vitest";
import { renderTemplateReal } from "@tests/mocks/hbs-helpers";

const CHOOSE = "systems/sohl/templates/dialog/strength-trial-dialog.hbs";
const ANSWER = "systems/sohl/templates/dialog/strength-trial-answer-dialog.hbs";

/**
 * Render the initiator's dialog.
 * @returns The rendered dialog.
 */
function choose() {
    return renderTemplateReal(CHOOSE, {
        parts: [{ code: "rhand", name: "Right Hand" }],
        targetParts: [{ code: "larm", name: "Left Arm" }],
        availableTA: 1,
    });
}

describe("Strength Trial dialogs", () => {
    it("the initiator's dialog asks for hands, target part and advantages, not the technique", () => {
        const html = choose();
        expect(html).toContain('name="firstHand"');
        expect(html).toContain('name="secondHand"');
        expect(html).toContain('name="targetPart"');
        expect(html).toContain('name="impactTA"');
        expect(html).not.toMatch(/Grab|Hold/);
        expect(html.match(/<select /g)).toHaveLength(3);
    });

    it("the target resisting a Hold is told it is a Hold", () => {
        const html = renderTemplateReal(ANSWER, { initiator: "Aldric", act: "SOHL.Hold.name" });
        expect(html).toContain("Aldric is attempting a Hold on you.");
        expect(html).not.toMatch(/grab/i);
    });

    it("the target resisting a Grab is told it is a Grab", () => {
        const html = renderTemplateReal(ANSWER, { initiator: "Aldric", act: "SOHL.Grab.name" });
        expect(html).toContain("Aldric is attempting a Grab on you.");
    });
});
