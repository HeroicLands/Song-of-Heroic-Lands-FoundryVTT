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

import { afterEach, describe, expect, it, vi } from "vitest";
import { styleRomandonJournalLinks } from "@src/apps/foundry/romandon-journal-links";

// The production shim imports the Combat document, which needs a Foundry base class.
vi.mock("@src/document/combat/foundry/SohlCombat", () => ({ SohlCombat: class {} }));
import { fvttOnJournalPageView } from "../../src/core/FoundryHelpers";

afterEach(() => vi.unstubAllGlobals());

const label = "🧭 Dun & Khelathu";
const runs = [
    { start: 3, end: 6 },
    { start: 9, end: 17 },
];
const markerAttribute = "data-sohl-rmn-link";

function text(data: string) {
    return { data, nodeType: 3 };
}

function makePage({
    metadata = JSON.stringify({ label, runs }),
    renderedLabel = label,
    className = "content-link",
    tag = "a",
    isNative = true,
    withIcon = true,
    withMarkup = false,
    unresolved = false,
    stripped = false,
    extraNode = false,
} = {}) {
    const nativeIcon = { localName: "i", nodeType: 1, childNodes: [] };
    const labelNode = {
        ...text(renderedLabel),
        replaceWith: vi.fn(({ children }: { children: unknown[] }) => {
            anchor.childNodes.splice(anchor.childNodes.indexOf(labelNode), 1, ...children);
        }),
    };
    const children: unknown[] = withIcon ? [nativeIcon, labelNode] : [labelNode];
    if (withMarkup) children.push({ localName: "em", nodeType: 1 });
    const nativeAttributes = new Map([
        ["class", className],
        ["data-uuid", "JournalEntry.abc"],
        ["draggable", "true"],
        ["data-hash", "directions"],
        ["data-tooltip", "Journal Entry"],
    ]);
    if (isNative) nativeAttributes.set("data-link", "");
    const anchor = Object.assign(new EventTarget(), {
        matches: vi.fn(
            (selector: string) =>
                selector === "a.content-link[data-link][data-uuid]:not(.broken)" &&
                tag === "a" &&
                className === "content-link" &&
                isNative,
        ),
        nodeType: 1,
        childNodes: children,
        attributes: nativeAttributes,
        ownerDocument: {
            createDocumentFragment: () => {
                const children: unknown[] = [];
                return { children, append: (...nodes: unknown[]) => children.push(...nodes) };
            },
            createElement: (localName: string) => ({ localName, className: "", textContent: "" }),
            createTextNode: text,
        },
    });
    const marker: { getAttribute: (name: string) => string | null; childNodes: unknown[] } = {
        getAttribute: (name: string) => (name === markerAttribute ? metadata : null),
        childNodes: unresolved ? [text(`@UUID[JournalEntry.abc]{${label}}`)] : [anchor],
    };
    if (extraNode) marker.childNodes.push(text("extra"));
    const page = {
        querySelectorAll: vi.fn((selector: string) =>
            !stripped && selector === `span[${markerAttribute}]` ? [marker] : [],
        ),
    } as unknown as HTMLElement;
    return { page, marker, anchor, nativeIcon, labelNode };
}

describe("the Foundry v14 journal page hook", () => {
    it("decorates only text pages in view mode", () => {
        type Sheet = { isView: boolean; page: { type: string } };
        const on =
            vi.fn<(name: string, handler: (sheet: Sheet, element: HTMLElement) => void) => void>();
        vi.stubGlobal("Hooks", { on });

        fvttOnJournalPageView(styleRomandonJournalLinks);
        expect(on).toHaveBeenCalledOnce();
        expect(on).toHaveBeenCalledWith("renderJournalEntryPageSheet", expect.any(Function));
        const [, render] = on.mock.calls[0];
        const view = makePage();
        const edit = makePage();
        const image = makePage();

        render({ isView: true, page: { type: "text" } }, view.page);
        render({ isView: false, page: { type: "text" } }, edit.page);
        render({ isView: true, page: { type: "image" } }, image.page);

        expect(view.labelNode.replaceWith).toHaveBeenCalledOnce();
        expect(edit.labelNode.replaceWith).not.toHaveBeenCalled();
        expect(image.labelNode.replaceWith).not.toHaveBeenCalled();
    });
});

describe("Rómandon labels on enriched journal pages", () => {
    it("styles just the marked runs and preserves the native anchor, icon and listeners", () => {
        const { page, marker, anchor, nativeIcon, labelNode } = makePage();
        const clickHandler = vi.fn();
        const dragHandler = vi.fn();
        anchor.addEventListener("click", clickHandler);
        anchor.addEventListener("dragstart", dragHandler);
        const nativeAttributes = new Map(anchor.attributes);

        styleRomandonJournalLinks(page);
        styleRomandonJournalLinks(page);

        expect(marker.childNodes[0]).toBe(anchor);
        expect(anchor.attributes).toEqual(nativeAttributes);
        expect(anchor.childNodes[0]).toBe(nativeIcon);
        expect(anchor.childNodes.slice(1)).toEqual([
            text("🧭 "),
            { localName: "span", className: "rmn", textContent: "Dun" },
            text(" & "),
            { localName: "span", className: "rmn", textContent: "Khelathu" },
        ]);
        expect(labelNode.replaceWith).toHaveBeenCalledOnce();
        anchor.dispatchEvent(new Event("click"));
        anchor.dispatchEvent(new Event("dragstart"));
        expect(clickHandler).toHaveBeenCalledOnce();
        expect(dragHandler).toHaveBeenCalledOnce();
    });

    it("uses the document of the anchor and preserves literal markup characters as text", () => {
        const raw = '<tag> & "Dun"';
        const { page, anchor } = makePage({
            metadata: JSON.stringify({ label: raw, runs: [{ start: 9, end: 12 }] }),
            renderedLabel: raw,
            withIcon: false,
        });
        styleRomandonJournalLinks(page);
        expect(anchor.childNodes).toEqual([
            text('<tag> & "'),
            { localName: "span", className: "rmn", textContent: "Dun" },
            text('"'),
        ]);
    });

    it.each([
        { metadata: "{" },
        { metadata: "null" },
        { metadata: JSON.stringify({ label, runs: [] }) },
        { metadata: JSON.stringify({ label, runs: [null] }) },
        { metadata: JSON.stringify({ label, runs: [{ start: -1, end: 6 }] }) },
        { metadata: JSON.stringify({ label, runs: [{ start: 3, end: 3 }] }) },
        { metadata: JSON.stringify({ label, runs: [{ start: 0, end: 99 }] }) },
        { metadata: JSON.stringify({ label, runs: [{ start: 3.5, end: 6 }] }) },
        { metadata: JSON.stringify({ label, runs: [{ start: 1, end: 6 }] }) },
        { metadata: JSON.stringify({ label, runs: [{ start: 0, end: label.length }] }) },
        { metadata: JSON.stringify({ label, runs: [runs[1], runs[0]] }) },
        { metadata: JSON.stringify({ label, runs: [runs[0], { start: 4, end: 7 }] }) },
        { renderedLabel: "🧭 Din & Khelathu" },
        { className: "content-link broken" },
        { isNative: false },
        { tag: "div" },
        { withMarkup: true },
        { unresolved: true },
        { stripped: true },
        { extraNode: true },
    ])("preserves Foundry's output when the marker or link differs (%j)", (options) => {
        const { page, marker, anchor, labelNode } = makePage(options);
        const markerChildren = [...marker.childNodes];
        const anchorChildren = [...anchor.childNodes];
        styleRomandonJournalLinks(page);
        expect(marker.childNodes).toEqual(markerChildren);
        expect(anchor.childNodes).toEqual(anchorChildren);
        expect(labelNode.replaceWith).not.toHaveBeenCalled();
    });
});
