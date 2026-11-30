/**
 * @file In-memory password policy adapter.
 */

import type {
  PasswordPolicyPort,
  PasswordPolicyResult,
  PasswordPolicyReason,
} from '../domain/ports/password-policy.port.js';
import { BREACHED_PASSWORD_SAMPLES } from '../../../common/fixtures/breached-password.fixtures.js';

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

export class PasswordPolicyMemoryAdapter implements PasswordPolicyPort {
  public async check(password: string): Promise<PasswordPolicyResult> {
    const reasons: PasswordPolicyReason[] = [];
    if (typeof password !== 'string' || password.length < MIN_LENGTH) {
      reasons.push('too-short');
    }
    const lower = String(password).toLowerCase();
    if (COMMON_PASSWORDS.has(lower)) {
      reasons.push('common');
    }
    if (BREACHED_PASSWORD_SAMPLES.includes(password)) {
      reasons.push('breached');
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

export class MemoryPasswordPolicyAdapter extends PasswordPolicyMemoryAdapter {}
export class InMemoryPasswordPolicyAdapter extends PasswordPolicyMemoryAdapter {}
