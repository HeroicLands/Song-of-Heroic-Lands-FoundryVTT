/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * A {@link foundry.data.fields.StringField} that validates its value is a
 * well-formed URL.
 */
export class URLField extends foundry.data.fields.StringField {
    /** Default field options: optional, blank-allowed, trimmed, non-nullable string. */
    protected static override get _defaults(): foundry.data.fields.StringField.Options<unknown> {
        return foundry.utils.mergeObject(super._defaults, {
            blank: true,
            trim: true,
            initial: "",
        });
    }

    /**
     * Validate that `value` is a well-formed `http(s)` URL, in addition to the
     * base {@link foundry.data.fields.StringField} checks.
     *
     * @param value - The string to validate.
     * @param options - Forwarded to `super._validateType`.
     * @throws {Error} If `value` is not a valid URL.
     * @throws {Error} If the URL's protocol is not `http:` or `https:`.
     */
    protected override _validateType(
        value: string,
        options?: foundry.data.fields.DataField.ValidateOptions<this>,
    ): boolean | void {
        super._validateType(value, options);
        if (!value) return; // blank allowed
        let url;
        try {
            url = new URL(value);
        } catch {
            throw new Error(`"${value}" is not a valid URL`);
        }
        if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error(`URL must use http(s); got ${url.protocol}`);
        }
    }
}
