/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Guard target graphics deliberately absent when headless Token.draw is skipped.
 * Initialized graphics retain the native renderer and its errors; targeting
 * documents, user target sets, and all gameplay behavior remain untouched.
 * @param {object} proto - The native Token placeable prototype.
 */
export function guardUndrawnTokenTargets(proto) {
    for (const [method, graphics] of [
        ["_drawTargetArrows", "targetArrows"],
        ["_drawTargetPips", "targetPips"],
    ]) {
        const native = proto[method];
        if (typeof native !== "function") continue;
        proto[method] = function (...args) {
            if (this[graphics] == null) return;
            return native.apply(this, args);
        };
    }
}
