import { createHash } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import {
  HttpTimeoutError,
  InjectHttpClient,
  type HttpClient,
} from '@nestjs/http-client';
import { CacheService } from '../../../common/cache/cache.service.js';
import { passwordPolicyConfig } from '../../../config/password-policy.config.js';

/** Where Have I Been Pwned serves the SHA-1 suffix ranges. */
export const breachRangeUrl = 'https://api.pwnedpasswords.com/range';

/** Namespace of the cached ranges, so they never collide with other entries. */
const CACHE_PREFIX = 'auth:breach:';

/** One line of a range answer: the 35 remaining hex digits, then a count. */
const RANGE_LINE = /^([0-9a-f]{35}):(\d+)$/i;

/**
 * Why the lookup could not answer.
 *
 * Returned only when the policy fails closed; with the default fail-open the
 * password is allowed and the reason is logged instead.
 */
export type BreachCheckFailure = 'timeout' | 'http' | 'malformed';

/**
 * What the caller may do with the password.
 *
 * `allowed` covers both a range without the suffix (`clean`) and a failed
 * lookup the policy let through (`fail-open`). `unavailable` is what a
 * fail-closed policy answers instead.
 */
export type BreachCheckResult =
  | { status: 'allowed'; via: 'clean' | 'fail-open' }
  | { status: 'breached'; count: number }
  | { status: 'unavailable'; reason: BreachCheckFailure };

/**
 * Asks Have I Been Pwned whether a password appears in a public breach.
 *
 * Only the first five characters of the SHA-1 leave the process. The password
 * itself, and the other 35 characters, never do: the range API answers with
 * every suffix that starts with those five, and the match happens here. The
 * password has to be in the NFKC form `PasswordPolicyService` returned, so the
 * digest covers the same bytes `PasswordHasher` stored the password under.
 *
 * SHA-1 is deliberate: `kAnonymityDigest` explains why the weak algorithm is
 * the correct one for this lookup and not a way to store a password.
 *
 * A range is cached under its five characters for `cacheTtlMs`, because the
 * answer is the same for every password with that prefix. A cache that fails
 * is skipped rather than fatal, and an answer without range lines is treated
 * as a failed lookup, not as "not breached", and is not cached.
 *
 * A timeout, an HTTP failure or a malformed answer follows `failOpen`: the
 * password is allowed by default so an outage at the API cannot stop sign-ups,
 * or refused when the app has to fail closed. The log line names the reason
 * and never the password or its digest.
 *
 * @see https://haveibeenpwned.com/API/v3#PwnedPasswords
 */
@Injectable()
export class BreachCheckService {
  private readonly logger = new Logger(BreachCheckService.name);

  constructor(
    @InjectHttpClient('hibp')
    private readonly http: HttpClient,
    private readonly cache: CacheService,
    @Inject(passwordPolicyConfig.KEY)
    private readonly config: ConfigType<typeof passwordPolicyConfig>,
  ) {}

  /** A disabled check answers `clean` without a request. */
  async check(password: string): Promise<BreachCheckResult> {
    if (!this.config.breachCheck.enabled) {
      return { status: 'allowed', via: 'clean' };
    }

    const { prefix, suffix } = this.kAnonymityDigest(password);

    const cached = await this.readRange(prefix);

    if (cached !== undefined) {
      return this.applyPolicy(this.parseRange(cached, suffix));
    }

    let range: string;

    try {
      range = await this.fetchRange(prefix);
    } catch (error) {
      return this.unavailable(
        error instanceof HttpTimeoutError ? 'timeout' : 'http',
        error,
      );
    }

    const result = this.parseRange(range, suffix);

    if (result.status !== 'unavailable') {
      await this.storeRange(prefix, range);
    }

    return this.applyPolicy(result);
  }

  /**
   * Upper-case SHA-1 hex, split into the range prefix and the suffix.
   *
   * The algorithm is the range API's, not the app's: Have I Been Pwned only
   * answers SHA-1 (or NTLM) digests, so a stronger hash matches no suffix and
   * would report every password as clean. The digest is a one-way lookup key
   * for an anonymous five-character range, never a stored credential: only
   * `prefix` leaves the process, `suffix` stays in memory for this request,
   * nothing writes the digest down, and `PasswordHasher` remains the only
   * thing that hashes a password for storage. The password is encoded as
   * UTF-8, the form the API hashed when it built its list.
   *
   * CodeQL reports `js/insufficient-password-hash` and
   * `js/weak-cryptographic-algorithm` on this function, and SonarJS reports
   * S4790. All three are expected: dismiss the CodeQL alerts with this
   * explanation in code scanning, and leave the `NOSONAR` below for SonarQube
   * and SonarLint, instead of replacing SHA-1. A stronger algorithm would
   * silently stop the breach check from matching anything.
   */
  private kAnonymityDigest(password: string): {
    prefix: string;
    suffix: string;
  } {
    // SHA-1 is the range API's algorithm, not a password hash: see above.
    const hash = createHash('sha1') // NOSONAR
      .update(password, 'utf8')
      .digest('hex')
      .toUpperCase();

    return { prefix: hash.slice(0, 5), suffix: hash.slice(5) };
  }

  private cacheKey(prefix: string): string {
    return `${CACHE_PREFIX}${prefix}`;
  }

  /** A failed cache read is logged and treated as a miss. */
  private async readRange(prefix: string): Promise<string | undefined> {
    try {
      return await this.cache.get<string>(this.cacheKey(prefix));
    } catch (error) {
      this.logger.warn(
        'Password breach cache read failed; asking Have I Been Pwned instead',
        error instanceof Error ? error.stack : String(error),
      );

      return undefined;
    }
  }

  /** A failed write only costs the next request a lookup, so it is logged. */
  private async storeRange(prefix: string, range: string): Promise<void> {
    try {
      await this.cache.set(
        this.cacheKey(prefix),
        range,
        this.config.breachCheck.cacheTtlMs,
      );
    } catch (error) {
      this.logger.warn(
        'Password breach cache write failed; the next sign-up asks again',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private async fetchRange(prefix: string): Promise<string> {
    const response = await this.http.get(`/${prefix}`, {
      responseType: 'text',
      headers: { 'add-padding': 'true' },
      timeout: this.config.breachCheck.timeoutMs,
      // A sign-up waits for this answer; a slow API should not hold it for
      // three attempts.
      retry: false,
    });

    return response.data;
  }

  /**
   * Finds the suffix in the range answer. The comparison ignores case, and a
   * suffix the API padded in with a zero count is not a breach.
   */
  private parseRange(body: string, suffix: string): BreachCheckResult {
    let lines = 0;

    for (const line of body.split(/\r?\n/)) {
      const match = RANGE_LINE.exec(line.trim());

      if (!match) {
        continue;
      }

      lines += 1;

      if (match[1].toUpperCase() === suffix) {
        const count = Number(match[2]);

        return count > 0
          ? { status: 'breached', count }
          : { status: 'allowed', via: 'clean' };
      }
    }

    return lines === 0
      ? { status: 'unavailable', reason: 'malformed' }
      : { status: 'allowed', via: 'clean' };
  }

  /** Turns an unanswered lookup into the configured fail-open or fail-closed. */
  private applyPolicy(result: BreachCheckResult): BreachCheckResult {
    return result.status === 'unavailable'
      ? this.unavailable(result.reason)
      : result;
  }

  private unavailable(
    reason: BreachCheckFailure,
    cause?: unknown,
  ): BreachCheckResult {
    const { failOpen } = this.config.breachCheck;
    const message = `Password breach check unavailable (${reason}); ${
      failOpen ? 'allowing' : 'refusing'
    } the password`;

    if (cause instanceof Error) {
      this.logger.warn(message, cause.stack);
    } else {
      this.logger.warn(message);
    }

    return failOpen
      ? { status: 'allowed', via: 'fail-open' }
      : { status: 'unavailable', reason };
  }
}
