// This file is part of HeroicLands.
// Copyright (c) 2026-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
// SPDX-License-Identifier: GPL-3.0-or-later

/**
 * TestResult is abstract and cannot be instantiated directly.
 * These placeholders document what should be tested via concrete subclasses
 * (SuccessTestResult, OpposedTestResult, etc.).
 */
describe("TestResult (abstract)", () => {
    describe("constructor", () => {
        it.todo("throws when no parent is provided in options");
        it.todo("sets speaker from data or creates default SohlSpeaker");
        it.todo("sets name, title, and description from data with defaults");
    });

    describe("properties", () => {
        it.todo("description getter returns _description");
        it.todo("parent getter returns _parent");
        it.todo("name getter returns _name");
        it.todo("title getter returns _title");
        it.todo("speaker getter returns _speaker");
    });

    describe("evaluate()", () => {
        it.todo("returns true by default (base implementation)");
    });

    describe("toJSON()", () => {
        it.todo("serializes the result to a plain object via its curated toJSON");
    });

    describe("constants", () => {
        it.todo("SUCCESS is 1");
        it.todo("FAILURE is 0");
    });
});
