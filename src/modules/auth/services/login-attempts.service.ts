import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { normalizeIp } from '@nestjs/throttler';
import { CacheService } from '../../../common/cache/cache.service.js';
import { normalizeEmail } from '../../../common/utils/account-email.util.js';
import { loginAttemptsConfig } from '../../../config/login-attempts.config.js';

/** Prefix of the attempt keys, so they never collide with other cache entries. */
const KEY_PREFIX = 'login:';

/** Prefix of the per-address keys of the credential stuffing detector. */
const STUFFING_PREFIX = 'stuffing:';

/** What the cache holds for one account-and-address key. */
interface AttemptRecord {
  /** Failure stamps inside the sliding window, oldest first. */
  failures: number[];
  /** Set once the limit is reached; the key is free again after it. */
  lockedUntil: number | null;
}

/** One account that failed from an address, and when it last did. */
interface AccountAttempt {
  account: string;
  at: number;
}

/**
 * What the caller may tell the client.
 *
 * `retryAfterMs` is the `Retry-After` delay: the rest of a lockout, or the
 * growing pause that follows a failure under the limit. `blocked` can also
 * come from the credential stuffing detector, which blocks the whole address;
 * `failures` is then the account count.
 */
export interface LoginAttemptState {
  failures: number;
  blocked: boolean;
  retryAfterMs: number;
}

/** What the credential stuffing detector answers for one address. */
export interface CredentialStuffingState {
  accounts: number;
  blocked: boolean;
  retryAfterMs: number;
}

/** The state of a key the cache could not answer for: let the request in. */
const ALLOWED: LoginAttemptState = {
  failures: 0,
  blocked: false,
  retryAfterMs: 0,
};

const NO_STUFFING: CredentialStuffingState = {
  accounts: 0,
  blocked: false,
  retryAfterMs: 0,
};

/**
 * Counts failed sign-ins per account and address, and looks for stuffing.
 *
 * The per-account key is `login:<normalized email>:<normalized ip>`, so
 * `Ada@Example.com` and `ada@example.com` share one budget, and a guesser
 * cannot spend another account's budget or hide behind an IPv6 spelling.
 * Failures slide through one window; the last `maxAttempts` stamps are kept,
 * so a flood cannot grow the entry without limit. Under the limit each failure
 * asks the client to wait a little longer, doubling from `backoffBaseMs`.
 * Reaching the limit replaces the stamps with a lockout that ends `lockoutTtl`
 * later, without looking at the old stamps: the budget is fresh when the
 * lockout expires. A request during a lockout is not counted, so it cannot
 * extend it.
 *
 * The per-address key is `stuffing:<normalized ip>` and holds the distinct
 * accounts that failed from it inside the longer `stuffingWindowMs`. When the
 * count reaches `stuffingMaxAccounts` the address is blocked until the oldest
 * of those accounts leaves the window; failures during that block are not
 * counted, so it is not extended. The detector logs one warning when an
 * address is blocked, without the address or any account, and is otherwise
 * silent.
 *
 * Both counters live in the shared cache, so every instance counts the same
 * failures. Because a lockout can stop every sign-in for one account, a cache
 * that cannot be read or written lets the request through instead of failing
 * it: a counter outage must not become an outage of the whole sign-in route.
 * The failure is logged, without the address or the key. Nothing here locks an
 * account globally: the lock belongs to the account-and-address key, and the
 * stuffing block to one address.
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
    const record = this.recent(await this.readFailures(key), now);

    if (this.isLocked(record, now)) {
      return this.state(record, now);
    }

    const failures = [...record.failures, now].slice(-this.config.maxAttempts);
    const locked = failures.length >= this.config.maxAttempts;
    const next: AttemptRecord = locked
      ? { failures: [], lockedUntil: now + this.config.lockoutMs }
      : { failures, lockedUntil: null };

    if (!(await this.write(key, next))) {
      return ALLOWED;
    }

    const account = this.state(next, now);
    const stuffing = await this.recordAccount(email, ip, now);

    return stuffing.blocked && !account.blocked
      ? {
          failures: stuffing.accounts,
          blocked: true,
          retryAfterMs: stuffing.retryAfterMs,
        }
      : account;
  }

  /** The current state without adding a failure. */
  async status(
    email: string,
    ip: string,
    now = Date.now(),
  ): Promise<LoginAttemptState> {
    return this.state(
      this.recent(await this.readFailures(this.key(email, ip)), now),
      now,
    );
  }

  /** The credential stuffing state of one address, without recording. */
  async stuffingStatus(
    ip: string,
    now = Date.now(),
  ): Promise<CredentialStuffingState> {
    return this.stuffingState(
      this.recentAccounts(await this.readAccounts(this.stuffingKey(ip)), now),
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

    await this.clearAccount(email, ip);
  }

  /** `login:<normalized email>:<normalized ip>`. */
  key(email: string, ip: string): string {
    return `${KEY_PREFIX}${normalizeEmail(email)}:${this.address(ip)}`;
  }

  /** `stuffing:<normalized ip>`. */
  stuffingKey(ip: string): string {
    return `${STUFFING_PREFIX}${this.address(ip)}`;
  }

  private address(ip: string): string {
    return normalizeIp(ip.trim());
  }

  /**
   * Adds one failed account to the detector of the address and answers its new
   * state. A failed read starts from scratch; a failed write lets the request
   * through.
   */
  private async recordAccount(
    email: string,
    ip: string,
    now: number,
  ): Promise<CredentialStuffingState> {
    const key = this.stuffingKey(ip);
    const accounts = this.recentAccounts(await this.readAccounts(key), now);
    const current = this.stuffingState(accounts, now);

    // A blocked address is not extended by the failures that hit it.
    if (current.blocked) {
      return current;
    }

    const account = normalizeEmail(email);
    const seen = accounts.find((entry) => entry.account === account);

    if (seen) {
      seen.at = now;
    } else {
      accounts.push({ account, at: now });
    }

    const kept = accounts
      .sort((left, right) => left.at - right.at)
      .slice(-this.config.stuffingMaxAccounts);

    if (!(await this.writeAccounts(key, kept))) {
      return NO_STUFFING;
    }

    const next = this.stuffingState(kept, now);

    if (next.blocked && !current.blocked) {
      this.logger.warn(
        `Credential stuffing suspected: ${next.accounts} distinct accounts failed from one client address inside the window; sign-in from it is blocked for the rest of the window`,
      );
    }

    return next;
  }

  /** Drops one account from the detector of the address, after a success. */
  private async clearAccount(email: string, ip: string): Promise<void> {
    const key = this.stuffingKey(ip);
    const account = normalizeEmail(email);

    try {
      const stored = await this.cache.get<AccountAttempt[]>(key);
      const accounts = Array.isArray(stored) ? stored : [];
      const kept = accounts.filter((entry) => entry.account !== account);

      if (kept.length !== accounts.length) {
        await this.cache.set(key, kept, this.config.stuffingWindowMs);
      }
    } catch (error) {
      this.warn('Credential stuffing counter could not be cleared', error);
    }
  }

  /** A failed read is treated as an empty record; the write will tell. */
  private async readFailures(key: string): Promise<AttemptRecord> {
    try {
      const stored = await this.cache.get<AttemptRecord>(key);

      return stored && Array.isArray(stored.failures)
        ? stored
        : { failures: [], lockedUntil: null };
    } catch (error) {
      this.warn('Sign-in attempt counter could not be read', error);

      return { failures: [], lockedUntil: null };
    }
  }

  /** A failed read is treated as nothing recorded; the write will tell. */
  private async readAccounts(key: string): Promise<AccountAttempt[]> {
    try {
      const stored = await this.cache.get<AccountAttempt[]>(key);

      return Array.isArray(stored) ? stored : [];
    } catch (error) {
      this.warn('Credential stuffing counter could not be read', error);

      return [];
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

  /** A failed write lets the request through: the detector is best-effort. */
  private async writeAccounts(
    key: string,
    accounts: AccountAttempt[],
  ): Promise<boolean> {
    try {
      await this.cache.set(key, accounts, this.config.stuffingWindowMs);

      return true;
    } catch (error) {
      this.warn('Credential stuffing counter could not be written', error);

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

  /** The accounts still inside the longer window, oldest first. */
  private recentAccounts(
    accounts: AccountAttempt[],
    now: number,
  ): AccountAttempt[] {
    const oldest = now - this.config.stuffingWindowMs;

    return accounts
      .filter((entry) => entry.at > oldest)
      .sort((left, right) => left.at - right.at);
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

  private stuffingState(
    accounts: AccountAttempt[],
    now: number,
  ): CredentialStuffingState {
    const blocked = accounts.length >= this.config.stuffingMaxAccounts;
    const oldest = accounts[0]?.at;

    return {
      accounts: accounts.length,
      blocked,
      retryAfterMs:
        blocked && oldest !== undefined
          ? Math.max(0, oldest + this.config.stuffingWindowMs - now)
          : 0,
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
