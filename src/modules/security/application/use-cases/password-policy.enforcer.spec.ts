/**
 * @file Password policy enforcer spec.
 */

import { describe, expect, it, vi } from 'vitest';
import { PasswordPolicyEnforcer } from './password-policy.enforcer.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';

describe('PasswordPolicyEnforcer', () => {
  it('does nothing when policy passes', async () => {
    const policy = { check: vi.fn().mockResolvedValue({ ok: true, allowed: true, passed: true, reasons: [] }) };
    const enforcer = new PasswordPolicyEnforcer(policy as any);
    await expect(enforcer.enforce('good-password')).resolves.toBeUndefined();
    await expect(enforcer.execute({ password: 'good-password' })).resolves.toBeUndefined();
  });

  it('throws when policy rejects', async () => {
    const policy = { check: vi.fn().mockResolvedValue({ ok: false, allowed: false, passed: false, reasons: ['too-short'] }) };
    const enforcer = new PasswordPolicyEnforcer(policy as any);
    await expect(enforcer.enforce('short')).rejects.toBeInstanceOf(ValidationDomainError);
  });

  it('uses enforce if provided', async () => {
    const enforce = vi.fn().mockResolvedValue(undefined);
    const enforcer = new PasswordPolicyEnforcer({ enforce } as any);
    await enforcer.validate('x');
    expect(enforce).toHaveBeenCalledWith('x');
  });
});