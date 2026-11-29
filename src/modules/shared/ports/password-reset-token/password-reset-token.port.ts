/**
 * @file Password reset token port.
 */

/**
 * Narrow contract for issuing and atomically consuming single-use,
 * TTL-bound password reset tokens.
 */
export interface PasswordResetTokenPort {
  /** Issues a new random token bound to `userId` and valid for `ttl` seconds. */
  issue(userId: string, ttl: number): Promise<string>;
  /** Consumes `token` atomically; returns the user id once, then `null`. */
  consume(token: string): Promise<string | null>;
}

/** Backwards-compatible alias. */
export type PasswordResetToken = PasswordResetTokenPort;
