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

/**
 * The kinds of target a stored reference can name. Each value is also the leaf
 * of its `SOHL.MissingReference.Kind.*` localization key.
 */
export const MISSING_REFERENCE_KIND = {
    ACTOR: "actor",
    AFFILIATION: "affiliation",
    ATTRIBUTE: "attribute",
    COMBATANT: "combatant",
    DOCUMENT: "document",
    ITEM: "item",
    MACRO: "macro",
    MYSTICAL_ABILITY: "mysticalAbility",
    SKILL: "skill",
    STRIKE_MODE: "strikeMode",
    TOKEN: "token",
} as const;

/** One of the {@link MISSING_REFERENCE_KIND} values. */
export type MissingReferenceKind =
    (typeof MISSING_REFERENCE_KIND)[keyof typeof MISSING_REFERENCE_KIND];

/**
 * The document or logic that holds a reference: anything with a `uuid` and a
 * display `name`. A plain string serves as both.
 */
export type MissingReferenceOwner =
    { uuid?: string | null; name?: string | null } | string | null | undefined;

/** Options for {@link warnMissingReference}. */
export interface MissingReferenceWarnOptions {
    /**
     * Also show the warning as a UI notification. Use it where a person clicked
     * something and would otherwise see nothing happen.
     */
    notify?: boolean;
}

/** Keys of the references already warned about in this session. */
const warned = new Set<string>();

/**
 * The identity and label of a reference owner.
 * @param owner - The owner, a label string, or nothing.
 * @returns The key part and the display label; both are `""` without an owner.
 */
function describeOwner(owner: MissingReferenceOwner): { key: string; label: string } {
    if (owner == null) return { key: "", label: "" };
    if (typeof owner === "string") return { key: owner, label: owner };
    return {
        key: owner.uuid ?? owner.name ?? "",
        label: owner.name ?? owner.uuid ?? "",
    };
}

/**
 * Log one warning that a stored reference does not resolve.
 *
 * @remarks
 * Content is written by people over time, so a code, shortcode or UUID can name
 * something that is not present. The caller skips the part that depends on the
 * target and calls this once it knows the target is absent. Each distinct
 * owner, kind and reference warns once per session, so a lookup that runs on
 * every data preparation or render does not repeat the warning.
 *
 * A missing reference never makes a decision for the user. It only reduces
 * what the system offers.
 *
 * @param kind - What the reference names.
 * @param ref - The reference as stored: a code, a shortcode or a UUID.
 * @param owner - The document or logic holding the reference, when known.
 * @param options - See {@link MissingReferenceWarnOptions}.
 * @returns `true` when this call logged the warning, `false` when the same
 *   reference warned before.
 */
export function warnMissingReference(
    kind: MissingReferenceKind,
    ref: string,
    owner?: MissingReferenceOwner,
    options: MissingReferenceWarnOptions = {},
): boolean {
    const { key: ownerKey, label: ownerLabel } = describeOwner(owner);
    const key = `${ownerKey}\u0000${kind}\u0000${ref}`;
    if (warned.has(key)) return false;
    warned.add(key);
    const message =
        ownerLabel ? "SOHL.MissingReference.warning" : "SOHL.MissingReference.warningNoOwner";
    const data = {
        owner: ownerLabel,
        kind: sohl.i18n.localize(`SOHL.MissingReference.Kind.${kind}`),
        ref,
    };
    if (options.notify) sohl.log.uiWarn(message, data);
    else sohl.log.warn(message, data);
    return true;
}

/**
 * Forget every reference already warned about, so each warns again. A world
 * reload has the same effect.
 */
export function clearMissingReferenceWarnings(): void {
    warned.clear();
}

/**
 * Thrown while rebuilding a value from stored data when a reference the value
 * cannot exist without does not resolve. The boundary that started the rebuild
 * catches it, calls {@link warnMissingReference} and skips the work.
 */
export class MissingReferenceError extends Error {
    /** What the reference names. */
    readonly kind: MissingReferenceKind;

    /** The reference as stored. */
    readonly ref: string;

    /**
     * @param kind - What the reference names.
     * @param ref - The reference as stored.
     * @param message - The error message.
     */
    constructor(kind: MissingReferenceKind, ref: string, message?: string) {
        super(message ?? `Missing ${kind} reference "${ref}".`);
        this.name = "MissingReferenceError";
        this.kind = kind;
        this.ref = ref;
    }
}
