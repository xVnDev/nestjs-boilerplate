import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { normalizeIp } from '@nestjs/throttler';
import { CacheService } from '../../../common/cache/cache.service.js';
import { normalizeEmail } from '../../../common/utils/account-email.util.js';
import { loginAttemptsConfig } from '../../../config/login-attempts.config.js';

/** Prefix of the attempt keys, so they never collide with other cache entries. */
const KEY_PREFIX = 'login:';

/**
 * What the caller may tell the client after a failure.
 *
 * `retryAfterMs` is `0` while under the limit, so the caller can answer `401`
 * and let the client try again.
 */
export interface LoginAttemptState {
  failures: number;
  blocked: boolean;
  retryAfterMs: number;
}

/**
 * Counts failed sign-ins per account and address in a sliding window.
 *
 * The key is `login:<normalized email>:<normalized ip>`, so `Ada@Example.com`
 * and `ada@example.com` share one budget, and a guesser cannot spend another
 * account's budget or hide behind an IPv6 spelling. Only the timestamps of
 * the last `maxAttempts` failures are kept: enough to know when the window
 * frees up, and bounded so a flood cannot grow the entry without limit.
 *
 * The counter lives in the shared cache, so every instance counts the same
 * failures. A read-modify-write through the cache is not atomic: two
 * simultaneous failures can lose one count, and the next request recovers
 * it. Losing a count never invents one.
 */
@Injectable()
export class LoginAttemptsService {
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
    const failures = this.recent(await this.read(key), now);

    failures.push(now);

    const kept = failures.slice(-this.config.maxAttempts);

    await this.cache.set(key, kept, this.config.windowMs);

    return this.state(kept, now);
  }

  /** The current state without adding a failure. */
  async status(
    email: string,
    ip: string,
    now = Date.now(),
  ): Promise<LoginAttemptState> {
    const failures = this.recent(await this.read(this.key(email, ip)), now);

    return this.state(failures, now);
  }

  /** Forgets the failures of a key, after a successful sign-in. */
  async clear(email: string, ip: string): Promise<void> {
    await this.cache.del(this.key(email, ip));
  }

  /** `login:<normalized email>:<normalized ip>`. */
  key(email: string, ip: string): string {
    return `${KEY_PREFIX}${normalizeEmail(email)}:${normalizeIp(ip.trim())}`;
  }

  /** A failed read counts as no failure so far. */
  private async read(key: string): Promise<number[]> {
    return (await this.cache.get<number[]>(key)) ?? [];
  }

  /** The stamps still inside the window, oldest first. */
  private recent(failures: number[], now: number): number[] {
    const oldest = now - this.config.windowMs;

    return failures.filter((at) => at > oldest);
  }

  private state(failures: number[], now: number): LoginAttemptState {
    const blocked = failures.length >= this.config.maxAttempts;
    const oldest = failures[0];

    return {
      failures: failures.length,
      blocked,
      retryAfterMs:
        blocked && oldest !== undefined
          ? Math.max(0, oldest + this.config.windowMs - now)
          : 0,
    };
  }
}
