/*
 * This file is part of HeroicLands.
 * Copyright (c) 2024-2027 Tom Rodriguez ("Toasty") — <toasty@heroiclands.org>
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Error raised when an expression cannot be parsed, fails validation, or throws
 * during evaluation — and when a helper rejects its input. Every failure
 * surfaced by {@link SafeExpression} (and the built-in helpers) is an instance
 * of this class.
 *
 * It lives in its own module so that both {@link SafeExpression} and the
 * `ExpressionHelperRegistry` can throw it without forming an import cycle
 * (the registry is consulted by `SafeExpression`, so it must not import back
 * from it).
 */
export class SafeExpressionError extends Error {
    /**
     * Create a SafeExpressionError.
     * @param message - Human-readable description of the failure.
     * @param options - Optional error options, e.g. the underlying `cause`.
     * @param options.cause - The underlying error that triggered this failure.
     */
    constructor(message: string, options?: { cause?: unknown }) {
        super(message, options);
        this.name = "SafeExpressionError";
    }
}

/**
 * Extract a readable message from an unknown thrown value.
 * @param err - The caught value.
 * @returns A human-readable message.
 */
export function errorMessage(err: unknown): string {
    return err instanceof Error ? err.message : String(err);
}
