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

import { toHTMLString, toFilePath } from "@src/utils/helpers";
import { dialog } from "@src/core/FoundryHelpers";
import { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import type { OfferedCombatManeuver } from "@src/entity/strikemode/combatManeuverOffer";

/**
 * Combat-input dialogs (attack and defense) and their combat-maneuver selects.
 * These are pure, side-effect-free UI helpers with no dependency on
 * {@link SohlCombatantLogic}; they live in their own module so the token-logic
 * layer can call {@link showDefenseDialog} without importing the
 * combatant-logic class (which would create a circular import through
 * `SohlLogic`).
 */

/**
 * The combat-maneuver select for one strike mode: the maneuvers offered with
 * that mode, as `<option>` choices keyed by their index in the offer.
 */
export interface CombatManeuverSelect {
    /** The key of the strike mode the select belongs to, as the mode select keys it. */
    modeKey: string;
    /** The form field name of the select. */
    name: string;
    /** `{ index: label }` for each offered maneuver. */
    choices: Record<string, string>;
    /** Whether the select starts hidden, its mode not being the selected one. */
    hidden: boolean;
}

/**
 * The form field name of the combat-maneuver select for one strike mode.
 * @param modeKey - The strike mode's key in the mode select.
 * @returns The field name.
 */
function maneuverFieldName(modeKey: string): string {
    return `maneuver-${modeKey}`;
}

/**
 * Build the combat-maneuver selects of a dialog: one per strike mode that is
 * offered at least one maneuver, and none for a mode offered nothing. Each
 * select's first option is "no maneuver", which the template renders and
 * selects, so a test is made with the plain strike mode unless the player
 * picks a maneuver. Only the select of the selected mode starts visible.
 *
 * @param offers - The maneuvers offered with each strike mode, by mode key.
 * @param selectedModeKey - The key of the mode the dialog starts on.
 * @returns The selects, in the order of `offers`.
 */
export function buildCombatManeuverSelects(
    offers: Record<string, readonly OfferedCombatManeuver[]>,
    selectedModeKey: string,
): CombatManeuverSelect[] {
    const selects: CombatManeuverSelect[] = [];
    for (const [modeKey, offered] of Object.entries(offers)) {
        if (!offered.length) continue;
        selects.push({
            modeKey,
            name: maneuverFieldName(modeKey),
            choices: Object.fromEntries(
                offered.map((o, idx) => [
                    String(idx),
                    sohl.i18n.format("SOHL.Dialog.CombatManeuver.option", {
                        maneuver: o.maneuver.name,
                        skill: o.skillName,
                    }),
                ]),
            ),
            hidden: modeKey !== selectedModeKey,
        });
    }
    return selects;
}

/**
 * Read the maneuver the player chose for the selected strike mode from a
 * submitted dialog form. The "no maneuver" option, a missing field and a
 * value outside the offer all read as no maneuver.
 *
 * @param form - The submitted form data.
 * @param modeKey - The key of the strike mode the player selected.
 * @param offered - The maneuvers offered with that mode.
 * @returns The chosen maneuver, or `undefined` for the plain strike mode.
 */
export function readCombatManeuverChoice(
    form: PlainObject,
    modeKey: string,
    offered: readonly OfferedCombatManeuver[] | undefined,
): OfferedCombatManeuver | undefined {
    const raw = form[maneuverFieldName(modeKey)];
    if (raw == null || raw === "") return undefined;
    const idx = Number.parseInt(String(raw), 10);
    return Number.isInteger(idx) ? offered?.[idx] : undefined;
}

/**
 * Show only the combat-maneuver select of the selected strike mode, and keep
 * it so as the player changes the mode. A hidden select keeps its value but is
 * never read, so only the selected mode's choice reaches the test.
 *
 * @param element - The dialog's root element.
 * @param modeSelectName - The form field name of the strike-mode select.
 */
export function wireCombatManeuverSelects(element: HTMLElement, modeSelectName: string): void {
    const form = element.querySelector("form");
    if (!form) return;
    const modeSelect = form.querySelector<HTMLSelectElement>(`[name="${modeSelectName}"]`);
    if (!modeSelect) return;
    const groups = Array.from(form.querySelectorAll<HTMLElement>("[data-maneuver-mode]"));
    if (!groups.length) return;
    const sync = (): void => {
        for (const group of groups) {
            group.hidden = group.dataset.maneuverMode !== modeSelect.value;
        }
    };
    modeSelect.addEventListener("change", sync);
    sync();
}

/** The attack dialog's results (from the dialog form or from `scope`). */
export interface AttackDialogResult {
    /** The targeted body part (shortcode). */
    aim: string;
    /** The StrikeMode pointer data. */
    mode: StrikeModeBase.PointerData;
    /** Player-entered additional modifier. */
    situationalModifier: number;
    /**
     * The combat maneuver the player chose for the selected mode; `undefined`
     * for the plain strike mode, and whenever the dialog is skipped.
     */
    maneuver?: OfferedCombatManeuver;
}

/**
 * Show the attack dialog (Strike Mode + Aim + Additional Modifier) and resolve
 * to the chosen inputs, or `null` if dismissed (or if there is no mode to offer).
 * Side-effect-free.
 *
 * The strike-mode select is keyed by each mode's **index in `modes`** — the same
 * convention the block dialog uses — because a strike-mode shortcode is unique
 * only within its own weapon, so two weapons can both offer a `swing`.
 *
 * A mode offered combat maneuvers gets a maneuver select, shown while that
 * mode is selected. Its first option, "no maneuver", is the default, so the
 * test is made with the plain strike mode unless the player picks one.
 * @param title - The dialog window title.
 * @param aimChoices - The body-part aim options.
 * @param defaultAim - The pre-selected aim shortcode.
 * @param modes - The strike modes to offer, in display order.
 * @param defaultModeIdx - The pre-selected strike-mode index in `modes`.
 * @param maneuvers - The combat maneuvers offered with each mode, parallel to
 *   `modes`; a mode with none, or a missing entry, gets no maneuver select.
 * @returns The chosen inputs, or `null` if the dialog was dismissed.
 */
export function showAttackDialog(
    title: string,
    aimChoices: Record<string, string>,
    defaultAim: string,
    modes: StrikeModeBase[],
    defaultModeIdx: number,
    maneuvers: readonly (readonly OfferedCombatManeuver[])[] = [],
): Promise<AttackDialogResult | null> {
    if (!modes.length) return Promise.resolve(null);
    const modeChoices: Record<string, string> = Object.fromEntries(
        modes.map((sm, idx) => [String(idx), sm.name]),
    );
    // An out-of-range default would leave the select with nothing selected and
    // no mode to fall back to, so pin it to a real entry.
    const fallbackIdx = modes[defaultModeIdx] ? defaultModeIdx : 0;
    const offers: Record<string, readonly OfferedCombatManeuver[]> = Object.fromEntries(
        modes.map((_sm, idx) => [String(idx), maneuvers[idx] ?? []]),
    );
    const maneuverSelects = buildCombatManeuverSelects(offers, String(fallbackIdx));
    return dialog({
        title,
        template: toFilePath("systems/sohl/templates/dialog/attack-dialog.hbs"),
        data: {
            aimChoices,
            defaultAim,
            modeChoices,
            defaultModeIdx: String(fallbackIdx),
            situationalModifier: 0,
            maneuverSelects,
        },
        callback: (f: PlainObject) => {
            const parsedIdx = Number.parseInt(String(f.modeIdx), 10);
            const chosenIdx = modes[parsedIdx] ? parsedIdx : fallbackIdx;
            const mode = modes[chosenIdx];
            const maneuver = readCombatManeuverChoice(f, String(chosenIdx), offers[chosenIdx]);
            return {
                aim: String(f.aim ?? defaultAim),
                situationalModifier: Number.parseInt(String(f.situationalModifier), 10) || 0,
                mode: mode.pointerData,
                ...(maneuver ? { maneuver } : {}),
            } satisfies AttackDialogResult;
        },
        render:
            maneuverSelects.length ?
                (element: HTMLElement) => wireCombatManeuverSelects(element, "modeIdx")
            :   undefined,
        rejectClose: false,
    }) as Promise<AttackDialogResult | null>;
}

/** The defense dialog's results. */
export interface DefenseDialogResult {
    /** The selected choice key (e.g. the chosen strike mode). */
    key: string;
    /** The player-entered situational modifier. */
    situationalModifier: number;
    /**
     * The combat maneuver the player chose for the selected choice; `undefined`
     * when none was chosen or none was offered.
     */
    maneuver?: OfferedCombatManeuver;
}

/**
 * The combat-maneuver selects of the defense dialog. The dialog's source is
 * fixed text: the labels and options, strike-mode and maneuver names included,
 * reach it as data, never as template source.
 */
const DEFENSE_MANEUVER_SELECTS =
    `{{#each maneuverSelects}}` +
    `<div class="form-group" data-maneuver-mode="{{this.modeKey}}"{{#if this.hidden}} hidden{{/if}}>` +
    `<label>{{localize "SOHL.Dialog.CombatManeuver.label"}}</label>` +
    `<select name="{{this.name}}">` +
    `<option value="" selected>{{localize "SOHL.Dialog.CombatManeuver.none"}}</option>` +
    `{{selectOptions this.choices}}` +
    `</select></div>` +
    `{{/each}}`;

/**
 * Show a defense dialog with a strike-mode select **and** an Additional Modifier
 * field, preselecting `defaultKey`; resolve to `{ key, situationalModifier }` or
 * `null` if dismissed. Side-effect-free. Used by Block and by the opposed-test
 * response.
 *
 * A choice offered combat maneuvers gets a maneuver select, shown while that
 * choice is selected. Its first option, "no maneuver", is the default, so the
 * test is made with the plain strike mode unless the player picks one.
 * @param title - The dialog window title.
 * @param selectLabel - The strike-mode select field label.
 * @param choices - The `{ key: label }` strike-mode options.
 * @param defaultKey - The pre-selected option key.
 * @param maneuvers - The combat maneuvers offered with each choice, by choice
 *   key; a choice with none gets no maneuver select.
 * @returns The chosen key, situational modifier and maneuver, or `null` if dismissed.
 */
export function showDefenseDialog(
    title: string,
    selectLabel: string,
    choices: Record<string, string>,
    defaultKey: string,
    maneuvers: Record<string, readonly OfferedCombatManeuver[]> = {},
): Promise<DefenseDialogResult | undefined> {
    const maneuverSelects = buildCombatManeuverSelects(maneuvers, defaultKey);
    return dialog({
        title,
        content: toHTMLString(
            `<form>` +
                `<div class="form-group"><label>{{selectLabel}}</label>` +
                `<select name="choice">{{selectOptions choices selected=defaultKey}}</select></div>` +
                DEFENSE_MANEUVER_SELECTS +
                `<div class="form-group"><label>{{localize "SOHL.Dialog.Attack.additionalModifier"}}</label>` +
                `<input type="number" name="situationalModifier" value="0" /></div>` +
                `</form>`,
        ),
        data: { selectLabel, choices, defaultKey, maneuverSelects },
        callback: (f: PlainObject) => {
            const key = String(f.choice ?? defaultKey);
            const maneuver = readCombatManeuverChoice(f, key, maneuvers[key]);
            return {
                key,
                situationalModifier: Number.parseInt(String(f.situationalModifier), 10) || 0,
                ...(maneuver ? { maneuver } : {}),
            } satisfies DefenseDialogResult;
        },
        render:
            maneuverSelects.length ?
                (element: HTMLElement) => wireCombatManeuverSelects(element, "choice")
            :   undefined,
        rejectClose: false,
    }) as Promise<DefenseDialogResult | undefined>;
}
