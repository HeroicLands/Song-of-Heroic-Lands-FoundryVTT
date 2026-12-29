/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/** Held-item identity is per body part, not per hit location. */
export interface GrabPart {
    /** Stable part code. */
    shortcode: string;
    /** Item held by the part, if any. */
    heldItemId: string | null;
    /** Whether this part can grip an object now. */
    canHoldItem: boolean;
    /** Immobilized hands cannot receive an object. */
    immobilized: boolean;
}

/** A won Grab's grip changes; inventory writes are owner-controlled separately. */
export interface GrabPlan {
    /** Object held in the struck part. */
    itemId: string;
    /** Every grip of that same object, including a two-handed grip. */
    releasePartCodes: string[];
    /** A usable empty hand of the taker, or null for the ground. */
    receivePartCode: string | null;
}

/**
 * Plan a won Grab from live target/taker body parts.
 * A full-handed taker still disarms; an empty struck part has no effect.
 * @param struckPartCode - The part struck; location within it is irrelevant.
 * @param targetParts - Live target grips.
 * @param takerParts - Live taker hands, in preferred order.
 * @returns Grip changes, or undefined when there is no held item to take.
 */
export function planGrab(
    struckPartCode: string,
    targetParts: readonly GrabPart[],
    takerParts: readonly GrabPart[],
): GrabPlan | undefined {
    const itemId = targetParts.find((part) => part.shortcode === struckPartCode)?.heldItemId;
    if (!itemId) return undefined;
    return {
        itemId,
        releasePartCodes: targetParts
            .filter((part) => part.heldItemId === itemId)
            .map((part) => part.shortcode),
        receivePartCode:
            takerParts.find((part) => part.canHoldItem && !part.heldItemId && !part.immobilized)
                ?.shortcode ?? null,
    };
}
