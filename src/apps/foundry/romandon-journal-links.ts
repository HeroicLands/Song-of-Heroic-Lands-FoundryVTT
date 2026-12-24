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

/** @ns-exclude */

const MARKER = "data-sohl-rmn-link";
const NATIVE_LINK = "a.content-link[data-link][data-uuid]:not(.broken)";

type LabelRun = { start: number; end: number };

/** Check that a range boundary does not split a UTF-16 surrogate pair. */
function isBoundary(label: string, offset: number): boolean {
    return offset === 0 || (label.codePointAt(offset - 1) ?? 0) <= 0xffff;
}

/** Read ordered, non-overlapping UTF-16 offsets for this exact label. */
function readRuns(metadata: string | null, label: string): LabelRun[] | undefined {
    if (metadata === null) return undefined;
    let marker: { label?: unknown; runs?: unknown } | null;
    try {
        marker = JSON.parse(metadata);
    } catch {
        return undefined;
    }
    if (marker?.label !== label || !Array.isArray(marker.runs) || marker.runs.length === 0)
        return undefined;

    const runs: LabelRun[] = [];
    let endOfPrevious = 0;
    let styledLength = 0;
    for (const run of marker.runs) {
        const { start, end } = run ?? {};
        if (
            !Number.isInteger(start) ||
            !Number.isInteger(end) ||
            start < endOfPrevious ||
            end <= start ||
            end > label.length ||
            !isBoundary(label, start) ||
            !isBoundary(label, end)
        )
            return undefined;
        runs.push({ start, end });
        endOfPrevious = end;
        styledLength += end - start;
    }
    return styledLength < label.length ? runs : undefined;
}

/**
 * Style marked portions of an enriched journal link in the rendered page.
 * A marker wraps one native anchor with a plain text label and an optional
 * leading icon. The label text node is the only node this function replaces.
 * @param root - The rendered journal page element.
 */
export function styleRomandonJournalLinks(root: HTMLElement): void {
    for (const marker of Array.from(root.querySelectorAll(`span[${MARKER}]`))) {
        if (marker.childNodes.length !== 1) continue;
        const candidate = marker.childNodes[0];
        if (candidate.nodeType !== 1) continue;
        const anchor = candidate as Element;
        if (!anchor.matches(NATIVE_LINK)) continue;

        const nodes = anchor.childNodes;
        if (nodes.length !== 1 && nodes.length !== 2) continue;
        if (nodes.length === 2) {
            const icon = nodes[0];
            if (
                icon.nodeType !== 1 ||
                (icon as Element).localName !== "i" ||
                icon.childNodes.length
            )
                continue;
        }
        const labelNode = nodes[nodes.length - 1];
        if (labelNode.nodeType !== 3) continue;
        const text = labelNode as Text;
        const label = text.data;
        const runs = readRuns(marker.getAttribute(MARKER), label);
        if (!runs) continue;

        const doc = anchor.ownerDocument;
        const replacement = doc.createDocumentFragment();
        let cursor = 0;
        for (const { start, end } of runs) {
            if (cursor < start) replacement.append(doc.createTextNode(label.slice(cursor, start)));
            const span = doc.createElement("span");
            span.className = "rmn";
            span.textContent = label.slice(start, end);
            replacement.append(span);
            cursor = end;
        }
        if (cursor < label.length) replacement.append(doc.createTextNode(label.slice(cursor)));
        text.replaceWith(replacement);
    }
}
