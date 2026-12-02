/**
 * @file Account rate-limit port.
 *
 * Per-account dimension complementing the per-IP `@nestjs/throttler`.
 * Keys are always hashed account identifiers; raw email or other PII must
 * never be used as a storage key. Implementations must be swappable behind
 * the {@link ACCOUNT_RATE_LIMIT} token.
 */

/** Result of consuming one unit from an account's rate-limit budget. */
export interface AccountRateLimitResult {
  /** `true` if the request is within the limit. */
  readonly allowed: boolean;
  /** Seconds until the current window resets (0 when allowed). */
  readonly retryAfter: number;
}

/** Narrow account rate-limit port (fixed window). */
export interface AccountRateLimitPort {
  /** Consumes one unit for `key` (a hashed account id); never raw email. */
  consume(key: string): Promise<AccountRateLimitResult>;
}

/** Backwards-compatible alias. */
export type AccountRateLimit = AccountRateLimitPort;

/** DI token for the account rate-limit port. */
export const ACCOUNT_RATE_LIMIT: symbol & {
  readonly __port: AccountRateLimitPort;
} = Symbol.for('ACCOUNT_RATE_LIMIT') as symbol & {
  readonly __port: AccountRateLimitPort;
};
