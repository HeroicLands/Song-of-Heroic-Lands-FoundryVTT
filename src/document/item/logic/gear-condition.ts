/*
 * This file is part of the Song of Heroic Lands (SoHL) system for Foundry VTT.
 * Copyright (c) 2024-2026 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 *
 * This work is licensed under the GNU General Public License v3.0 (GPLv3).
 * You may copy, modify, and distribute it under the terms of that license.
 *
 * For full terms, see the LICENSE.md file in the project root or visit:
 * https://www.gnu.org/licenses/gpl-3.0.html
 *
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ValueModifier } from "@src/entity/modifier/ValueModifier";
import { registerKind } from "@src/utils/kindRegistry";
import { VALUE_DELTA_OPERATOR } from "@src/utils/constants";
import type { GearLogic } from "./GearLogic";

/** A read-only condition snapshot; untracked gear has no numeric current pool. */
export interface GearCondition {
    /** Whether the authored positive base establishes a condition pool. */
    readonly tracked: boolean;
    /** Effective maximum, zero when untracked and at least one otherwise. */
    readonly maximum: number;
    /** Saved current clamped to maximum, or undefined when untracked. */
    readonly current: number | undefined;
    /** Points lost from maximum; zero when untracked. */
    readonly wear: number;
    /** Whether a tracked item has reached current zero. */
    readonly destroyed: boolean;
}

/**
 * Derive a condition pool without changing saved data.
 * @param baseMaximum - Authored base; zero means untracked regardless of effects.
 * @param effectiveMaximum - The maximum after Quality and other modifiers.
 * @param savedCurrent - Saved current, or undefined for a full pool.
 * @returns The tracked/max/current/wear/destruction snapshot.
 */
export function gearCondition(
    baseMaximum: number,
    effectiveMaximum: number,
    savedCurrent: number | undefined,
): GearCondition {
    if (!(baseMaximum > 0))
        return { tracked: false, maximum: 0, current: undefined, wear: 0, destroyed: false };
    const maximum = Math.max(1, effectiveMaximum);
    const current = Math.max(0, Math.min(maximum, savedCurrent ?? maximum));
    return { tracked: true, maximum, current, wear: maximum - current, destroyed: current === 0 };
}

/**
 * The existing durability effect binding, constrained by gear's pool rules.
 * Quality is one auditable additive delta; ordinary effect operators keep their
 * established order. The final getter enforces the gear bound even after an
 * override, ceiling or disabling effect. Parent gear supplies the live Quality
 * and tracking decision again after cloning or serialization.
 */
export class GearDurabilityModifier extends ValueModifier {
    /** Synchronize the single Quality delta before the ordinary modifier pass. */
    protected override _apply(): void {
        const gear = this.parent as GearLogic;
        if (
            gear.data.durabilityBase > 0 &&
            !this.deltas.some((delta) => delta.op === VALUE_DELTA_OPERATOR.OVERRIDE)
        ) {
            const quality = gear.quality.effective;
            const applied = this.get("GearQual");
            if (quality === 0) {
                if (applied) this.delete("GearQual");
            } else if (applied?.numValue !== quality) {
                this.add("SOHL.Gear.FIELDS.qualityBase.label", "GearQual", quality);
            }
        }
        super._apply();
    }

    /** Maximum after every effect: zero untracked, otherwise at least one. */
    override get effective(): number {
        const gear = this.parent as GearLogic;
        return gear.data.durabilityBase > 0 ? Math.max(1, super.effective) : 0;
    }
}

export namespace GearDurabilityModifier {
    /** Serialization key preserving the gear-specific constraint on revival. */
    export const Kind: string = "GearDurabilityModifier";
}

registerKind(GearDurabilityModifier.Kind, GearDurabilityModifier);
