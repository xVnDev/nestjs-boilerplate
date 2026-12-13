import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import {
  HttpTimeoutError,
  InjectHttpClient,
  type HttpClient,
} from '@nestjs/http-client';
import { passwordPolicyConfig } from '../../../config/password-policy.config.js';

/** Where Have I Been Pwned serves the SHA-1 suffix ranges. */
export const breachRangeUrl = 'https://api.pwnedpasswords.com/range';

/** One line of a range answer: the 35 remaining hex digits, then a count. */
const RANGE_LINE = /^([0-9a-f]{35}):(\d+)$/i;

/**
 * Why the lookup could not answer.
 *
 * The caller decides what an unavailable lookup means: `failOpen` lets the
 * password through, `failClosed` refuses it.
 */
export type BreachCheckFailure = 'timeout' | 'http' | 'malformed';

/** What the breach check found, including that it could not find out. */
export type BreachCheckResult =
  | { status: 'clean' }
  | { status: 'breached'; count: number }
  | { status: 'unavailable'; reason: BreachCheckFailure };

/**
 * Asks Have I Been Pwned whether a password appears in a public breach.
 *
 * Only the first five characters of the SHA-1 leave the process. The password
 * itself, and the other 35 characters, never do: the range API answers with
 * every suffix that starts with those five, and the match happens here. The
 * password has to be in the NFKC form `PasswordPolicyService` returned, so the
 * digest is the one the password was stored with.
 *
 * No range is cached here; that is the next step. This step also never logs
 * the password, the digest or the range body.
 *
 * @see https://haveibeenpwned.com/API/v3#PwnedPasswords
 */
@Injectable()
export class BreachCheckService {
  constructor(
    @InjectHttpClient('hibp')
    private readonly http: HttpClient,
    @Inject(passwordPolicyConfig.KEY)
    private readonly config: ConfigType<typeof passwordPolicyConfig>,
  ) {}

  /** A disabled check answers `clean` without a request. */
  async check(password: string): Promise<BreachCheckResult> {
    if (!this.config.breachCheck.enabled) {
      return { status: 'clean' };
    }

    const { prefix, suffix } = this.digest(password);

    try {
      const response = await this.http.get(`/${prefix}`, {
        responseType: 'text',
        headers: { 'add-padding': 'true' },
        timeout: this.config.breachCheck.timeoutMs,
        // A sign-up waits for this answer; a slow API should not hold it for
        // three attempts.
        retry: false,
      });

      return this.parseRange(response.data, suffix);
    } catch (error) {
      return {
        status: 'unavailable',
        reason: error instanceof HttpTimeoutError ? 'timeout' : 'http',
      };
    }
  }

  /** Upper-case SHA-1 hex, split into the range prefix and the suffix. */
  private digest(password: string): { prefix: string; suffix: string } {
    const hash = createHash('sha1')
      .update(password, 'utf8')
      .digest('hex')
      .toUpperCase();

    return { prefix: hash.slice(0, 5), suffix: hash.slice(5) };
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

        return count > 0 ? { status: 'breached', count } : { status: 'clean' };
      }
    }

    return lines === 0
      ? { status: 'unavailable', reason: 'malformed' }
      : { status: 'clean' };
  }
}
