/**
 * @file Password policy enforcer spec.
 */

import { describe, expect, it, vi } from 'vitest';
import { PasswordPolicyEnforcer } from './password-policy.enforcer.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';

describe('PasswordPolicyEnforcer', () => {
  it('does nothing when policy passes', async () => {
    const policy = {
      check: vi.fn().mockResolvedValue({
        ok: true,
        allowed: true,
        passed: true,
        reasons: [],
      }),
    };
    const enforcer = new PasswordPolicyEnforcer(policy as any);
    await expect(enforcer.enforce('good-password')).resolves.toBeUndefined();
    await expect(
      enforcer.execute({ password: 'good-password' }),
    ).resolves.toBeUndefined();
  });

  it('throws when policy rejects', async () => {
    const policy = {
      check: vi.fn().mockResolvedValue({
        ok: false,
        allowed: false,
        passed: false,
        reasons: ['too-short'],
      }),
    };
    const enforcer = new PasswordPolicyEnforcer(policy as any);
    await expect(enforcer.enforce('short')).rejects.toBeInstanceOf(
      ValidationDomainError,
    );
  });

  it('uses enforce if provided', async () => {
    const enforce = vi.fn().mockResolvedValue(undefined);
    const enforcer = new PasswordPolicyEnforcer({ enforce } as any);
    await enforcer.validate('x');
    expect(enforce).toHaveBeenCalledWith('x');
  });
});
describe('PasswordPolicyEnforcer extra', () => {
  it('constructs from a wrapped policy', () => {
    const policy = {
      check: vi.fn().mockResolvedValue({ ok: true, reasons: [] }),
    };
    const enforcer = new PasswordPolicyEnforcer({ policy } as any);
    expect(enforcer).toBeDefined();
  });

  it('exposes check', async () => {
    const policy = {
      check: vi.fn().mockResolvedValue({ ok: true, reasons: [] }),
    };
    const enforcer = new PasswordPolicyEnforcer(policy as any);
    const res = await enforcer.check('x');
    expect(res.ok).toBe(true);
  });

  it('uses validate branch', async () => {
    const validate = vi.fn().mockResolvedValue(undefined);
    const enforcer = new PasswordPolicyEnforcer({ validate } as any);
    await enforcer.validate('x');
    expect(validate).toHaveBeenCalledWith('x');
  });

  it('uses execute branch', async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const enforcer = new PasswordPolicyEnforcer({ execute } as any);
    await enforcer.execute({ password: 'x' });
    expect(execute).toHaveBeenCalledWith('x');
  });

  it('extracts password from string input', async () => {
    const check = vi.fn().mockResolvedValue({ ok: true, reasons: [] });
    const enforcer = new PasswordPolicyEnforcer({ check } as any);
    await enforcer.execute('secret' as any);
    expect(check).toHaveBeenCalledWith('secret');
  });

  it('uses check branch success and failure', async () => {
    const okPolicy = {
      check: vi.fn().mockResolvedValue({ ok: true, reasons: [] }),
    };
    const enforcerOk = new PasswordPolicyEnforcer(okPolicy as any);
    await expect(enforcerOk.enforce('x')).resolves.toBeUndefined();

    const badPolicy = {
      check: vi.fn().mockResolvedValue({ ok: false, reasons: ['too-short'] }),
    };
    const enforcerBad = new PasswordPolicyEnforcer(badPolicy as any);
    await expect(enforcerBad.enforce('x')).rejects.toBeInstanceOf(
      ValidationDomainError,
    );
  });
});
