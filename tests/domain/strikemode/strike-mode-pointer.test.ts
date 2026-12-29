/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import * as FoundryHelpers from "@src/core/FoundryHelpers";
import { StrikeModeBase } from "@src/entity/strikemode/StrikeModeBase";
import type { SohlLogic } from "@src/core/logic/SohlLogic";
import { ITEM_KIND } from "@src/utils/constants";

afterEach(() => vi.restoreAllMocks());
describe("live strike-mode pointers", () => {
    it.each([ITEM_KIND.WEAPONGEAR, ITEM_KIND.SKILL])(
        "resolves a %s mode by its shortcode",
        (kind) => {
            const mode = { shortcode: "cut" };
            vi.spyOn(FoundryHelpers, "fvttLogicFromUuidSync").mockReturnValue({
                kind,
                strikeModes: [mode],
            } as unknown as SohlLogic);
            expect(
                StrikeModeBase.fromPointerData({
                    itemUuid: "Actor.source.Item.weapon",
                    smId: "cut",
                }),
            ).toBe(mode);
            expect(
                StrikeModeBase.fromPointerData({
                    itemUuid: "Actor.source.Item.weapon",
                    smId: "missing",
                }),
            ).toBeUndefined();
        },
    );
});
