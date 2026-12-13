import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { normalizeIp } from '@nestjs/throttler';
import { CacheService } from '../../../common/cache/cache.service.js';
import { normalizeEmail } from '../../../common/utils/account-email.util.js';
import { loginAttemptsConfig } from '../../../config/login-attempts.config.js';

/** Prefix of the attempt keys, so they never collide with other cache entries. */
const KEY_PREFIX = 'login:';

/** What the cache holds for one key. */
interface AttemptRecord {
  /** Failure stamps inside the sliding window, oldest first. */
  failures: number[];
  /** Set once the limit is reached; the key is free again after it. */
  lockedUntil: number | null;
}

/**
 * What the caller may tell the client.
 *
 * `retryAfterMs` is the `Retry-After` delay: the rest of a lockout, or the
 * growing pause that follows a failure under the limit.
 */
export interface LoginAttemptState {
  failures: number;
  blocked: boolean;
  retryAfterMs: number;
}

/** The state of a key the cache could not answer for: let the request in. */
const ALLOWED: LoginAttemptState = {
  failures: 0,
  blocked: false,
  retryAfterMs: 0,
};

/**
 * Counts failed sign-ins per account and address, and backs off.
 *
 * The key is `login:<normalized email>:<normalized ip>`, so `Ada@Example.com`
 * and `ada@example.com` share one budget, and a guesser cannot spend another
 * account's budget or hide behind an IPv6 spelling. Failures slide through one
 * window; the last `maxAttempts` stamps are kept, so a flood cannot grow the
 * entry without limit.
 *
 * Under the limit each failure asks the client to wait a little longer,
 * doubling from `backoffBaseMs`. Reaching the limit replaces the stamps with a
 * lockout that ends `lockoutTtl` later, without looking at the old stamps: the
 * budget is fresh when the lockout expires. A request during a lockout is not
 * counted, so it cannot extend it.
 *
 * The counter lives in the shared cache, so every instance counts the same
 * failures. Because a lockout can stop every sign-in for one account, a cache
 * that cannot be read or written lets the request through instead of failing
 * it: a counter outage must not become an outage of the whole sign-in route.
 * The failure is logged, without the address or the key. Nothing here locks an
 * account globally: the lock belongs to the account-and-address key.
 */
@Injectable()
export class LoginAttemptsService {
  private readonly logger = new Logger(LoginAttemptsService.name);

  constructor(
    private readonly cache: CacheService,
    @Inject(loginAttemptsConfig.KEY)
    private readonly config: ConfigType<typeof loginAttemptsConfig>,
  ) {}

  /** Adds one failure and answers the new state for the key. */
  async recordFailure(
    email: string,
    ip: string,
    now = Date.now(),
  ): Promise<LoginAttemptState> {
    const key = this.key(email, ip);
    const record = this.recent(await this.read(key), now);

    if (this.isLocked(record, now)) {
      return this.state(record, now);
    }

    const failures = [...record.failures, now].slice(-this.config.maxAttempts);
    const locked = failures.length >= this.config.maxAttempts;
    const next: AttemptRecord = locked
      ? { failures: [], lockedUntil: now + this.config.lockoutMs }
      : { failures, lockedUntil: null };

    return (await this.write(key, next)) ? this.state(next, now) : ALLOWED;
  }
  /** The current state without adding a failure. */
  async status(
    email: string,
    ip: string,
    now = Date.now(),
  ): Promise<LoginAttemptState> {
    return this.state(
      this.recent(await this.read(this.key(email, ip)), now),
      now,
    );
  }

  /** Forgets the failures of a key, after a successful sign-in. */
  async clear(email: string, ip: string): Promise<void> {
    try {
      await this.cache.del(this.key(email, ip));
    } catch (error) {
      this.warn('Sign-in attempt counter could not be cleared', error);
    }
  }

  /** `login:<normalized email>:<normalized ip>`. */
  key(email: string, ip: string): string {
    return `${KEY_PREFIX}${normalizeEmail(email)}:${normalizeIp(ip.trim())}`;
  }

  /** A failed read is treated as an empty record; the write will tell. */
  private async read(key: string): Promise<AttemptRecord> {
    try {
      return (
        (await this.cache.get<AttemptRecord>(key)) ?? {
          failures: [],
          lockedUntil: null,
        }
      );
    } catch (error) {
      this.warn('Sign-in attempt counter could not be read', error);

      return { failures: [], lockedUntil: null };
    }
  }

  /** A failed write lets the request through: the count is best-effort. */
  private async write(key: string, record: AttemptRecord): Promise<boolean> {
    try {
      await this.cache.set(key, record, this.config.windowMs);

      return true;
    } catch (error) {
      this.warn('Sign-in attempt counter could not be written', error);

      return false;
    }
  }

  /** The stamps still inside the window, oldest first. */
  private recent(record: AttemptRecord, now: number): AttemptRecord {
    const oldest = now - this.config.windowMs;

    return {
      failures: record.failures.filter((at) => at > oldest),
      lockedUntil: record.lockedUntil,
    };
  }

  private isLocked(record: AttemptRecord, now: number): boolean {
    return record.lockedUntil !== null && record.lockedUntil > now;
  }

  private state(record: AttemptRecord, now: number): LoginAttemptState {
    if (this.isLocked(record, now)) {
      return {
        failures: this.config.maxAttempts,
        blocked: true,
        retryAfterMs: (record.lockedUntil ?? now) - now,
      };
    }

    const failures = record.failures.length;

    // A count at the limit without a lockout can only come from a truncated
    // or hand-written entry; block it for the rest of the window.
    if (failures >= this.config.maxAttempts) {
      const oldest = record.failures[0] ?? now;

      return {
        failures,
        blocked: true,
        retryAfterMs: Math.max(0, oldest + this.config.windowMs - now),
      };
    }

    return {
      failures,
      blocked: false,
      retryAfterMs: failures === 0 ? 0 : this.backoff(failures),
    };
  }

  /** `base * 2^(failures-1)`, capped by the window. */
  private backoff(failures: number): number {
    return Math.min(
      this.config.backoffBaseMs * 2 ** (failures - 1),
      this.config.windowMs,
    );
  }

  private warn(message: string, error: unknown): void {
    this.logger.warn(
      `${message}; letting the attempt through`,
      error instanceof Error ? error.stack : undefined,
    );
  }
}
