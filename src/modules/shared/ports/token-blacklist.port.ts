/**
 * @file Token blacklist port.
 */

/**
 * Narrow blacklist contract keyed by a token identifier (such as a `jti` or
 * token hash). TTL is expressed port-side via `expiresAt`.
 */
export interface TokenBlacklist {
  add(jti: string, expiresAt: Date): Promise<void>;
  has(jti: string): Promise<boolean>;
  delete(jti: string): Promise<void>;
}

export type TokenBlacklistPort = TokenBlacklist;
