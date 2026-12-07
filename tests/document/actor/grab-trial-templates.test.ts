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

const CHOOSE = "systems/sohl/templates/dialog/grab-trial-dialog.hbs";
const ANSWER = "systems/sohl/templates/dialog/grab-answer-dialog.hbs";

/** The data the initiator's dialog receives, with the technique's restriction. */
function choose(restriction: { takeOnly: boolean; holdOnly: boolean }) {
    return renderTemplateReal(CHOOSE, {
        parts: [{ code: "rhand", name: "Right Hand" }],
        targetParts: [{ code: "larm", name: "Left Arm" }],
        availableTA: 1,
        ...restriction,
    });
}

describe("Strength Trial dialogs", () => {
    it("a Grab's dialog fixes the take without a maneuver select", () => {
        const html = choose({ takeOnly: true, holdOnly: false });
        expect(html).toContain('<input type="hidden" name="manoeuvre" value="take" />');
        expect(html).not.toContain('<select name="manoeuvre"');
        expect(html).not.toContain("Hold");
    });

    it("a Hold's dialog fixes the hold without a maneuver select", () => {
        const html = choose({ takeOnly: false, holdOnly: true });
        expect(html).toContain('<input type="hidden" name="manoeuvre" value="hold" />');
        expect(html).not.toContain('<select name="manoeuvre"');
    });

    it("a mode permitting either act offers both in a select", () => {
        const html = choose({ takeOnly: false, holdOnly: false });
        expect(html).toMatch(/<select name="manoeuvre"><option value="take">Grab<\/option>/);
        expect(html).toContain('<option value="hold">Hold</option>');
    });

    it("the target resisting a Hold is told it is a Hold", () => {
        const html = renderTemplateReal(ANSWER, { initiator: "Aldric", manoeuvre: "hold" });
        expect(html).toContain("Aldric is attempting a Hold on you.");
        expect(html).not.toMatch(/grab/i);
    });

    it("the target resisting a Grab is told it is a Grab", () => {
        const html = renderTemplateReal(ANSWER, { initiator: "Aldric", manoeuvre: "take" });
        expect(html).toContain("Aldric is attempting a Grab on you.");
    });
});
