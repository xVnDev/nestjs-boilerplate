/**
 * @file k-anonymity breach-list password policy adapter.
 */

import { createHash } from 'node:crypto';
import type {
  PasswordPolicyPort,
  PasswordPolicyResult,
  PasswordPolicyReason,
} from '../domain/ports/password-policy.port.js';
import type { HttpClientPort } from '../../shared/ports/http-client.port.js';
import type { SecurityConfig } from '../../../common/config/security.config.js';

const COMMON_PASSWORDS = new Set([
  'password',
  'password123',
  '123456',
  '12345678',
  'qwerty',
  'letmein',
  'admin',
]);

const MIN_LENGTH = 8;

function sha1Hex(input: string): string {
  const bytes = Buffer.from(input, 'utf8');
  return createHash('sha1').update(bytes).digest('hex').toUpperCase(); // NOSONAR (HIBP k-anonymity requires SHA-1; only a 5-char prefix is transmitted)
}

function isHttpClient(v: unknown): v is HttpClientPort {
  return (
    !!v &&
    (typeof (v as any).get === 'function' ||
      typeof (v as any).request === 'function')
  );
}

export class PasswordPolicyBreachAdapter implements PasswordPolicyPort {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly client?: HttpClientPort;

  public constructor(
    configOrClient?: Partial<SecurityConfig> | HttpClientPort | string,
    client?: HttpClientPort,
  ) {
    if (isHttpClient(configOrClient)) {
      this.client = configOrClient;
      this.baseUrl = 'https://api.pwnedpasswords.com/range';
      this.token = '';
    } else if (typeof configOrClient === 'string') {
      this.baseUrl = configOrClient;
      this.token = '';
      this.client = client;
    } else {
      const cfg = (configOrClient ?? {}) as Partial<SecurityConfig>;
      this.baseUrl =
        cfg.breachApiBaseUrl || 'https://api.pwnedpasswords.com/range';
      this.token = cfg.breachApiToken || '';
      this.client = client;
    }
  }

  private async fetchRange(prefix: string): Promise<string> {
    const url = `${this.baseUrl.replace(/\/$/, '')}/${prefix}`;
    const headers: Record<string, string> = {};
    if (this.token) headers.Authorization = `Bearer ${this.token}`;

    if (this.client) {
      if (typeof this.client.get === 'function') {
        const res: any = await this.client.get(url, { headers });
        return typeof res === 'string' ? res : (res?.data ?? res?.body ?? '');
      }
      if (typeof this.client.request === 'function') {
        const res: any = await this.client.request({
          method: 'GET',
          url,
          headers,
        });
        return typeof res === 'string' ? res : (res?.data ?? res?.body ?? '');
      }
    }

    const res = await fetch(url, { headers });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  }

  public async check(candidate: string): Promise<PasswordPolicyResult> {
    const reasons: PasswordPolicyReason[] = [];
    if (typeof candidate !== 'string' || candidate.length < MIN_LENGTH) {
      reasons.push('too-short');
    }
    const lower = String(candidate).toLowerCase();
    if (COMMON_PASSWORDS.has(lower)) {
      reasons.push('common');
    }

    try {
      const normalized = String(candidate);
      const hash = sha1Hex(normalized);
      const prefix = hash.slice(0, 5);
      const suffix = hash.slice(5);
      const body = await this.fetchRange(prefix);
      const breached = body
        .split(/\r?\n/)
        .some((line) => line.split(':')[0].trim().toUpperCase() === suffix);
      if (breached) {
        reasons.push('breached');
      }
    } catch {
      reasons.push('unavailable');
    }

    const ok = reasons.length === 0;
    return {
      ok,
      allowed: ok,
      passed: ok,
      reasons,
    };
  }
}

export class BreachPasswordPolicyAdapter extends PasswordPolicyBreachAdapter {}
export class RemotePasswordPolicyAdapter extends PasswordPolicyBreachAdapter {}
export class HttpPasswordPolicyAdapter extends PasswordPolicyBreachAdapter {}
export class BreachListPasswordPolicyAdapter extends PasswordPolicyBreachAdapter {}
export class HIBPPasswordPolicyAdapter extends PasswordPolicyBreachAdapter {}
