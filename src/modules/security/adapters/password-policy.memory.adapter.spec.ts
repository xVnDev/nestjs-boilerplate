/**
 * @file In-memory password policy adapter spec.
 */

import { describe } from 'vitest';
import { definePasswordPolicyConformance } from '../password-policy.conformance-spec.js';
import { PasswordPolicyMemoryAdapter } from './password-policy.memory.adapter.js';

definePasswordPolicyConformance([
  { name: 'memory', create: () => new PasswordPolicyMemoryAdapter() },
]);

describe('PasswordPolicyMemoryAdapter extra', () => {
  it('rejects weak and breached samples', async () => {
    const { PasswordPolicyMemoryAdapter } =
      await import('./password-policy.memory.adapter.js');
    const adapter = new PasswordPolicyMemoryAdapter();
    const weak = await adapter.check('password');
    expect(weak.ok).toBe(false);
    // may or may not be in fixture; at least short rejected
    const short = await adapter.check('abc');
    expect(short.reasons).toContain('too-short');
  });
});
describe('PasswordPolicyMemoryAdapter extra2', () => {
  it('marks a breached sample', async () => {
    const { BREACHED_PASSWORD_SAMPLES } =
      await import('../../../common/fixtures/breached-password.fixtures.js');
    const { PasswordPolicyMemoryAdapter } =
      await import('./password-policy.memory.adapter.js');
    const adapter = new PasswordPolicyMemoryAdapter();
    const res = await adapter.check(BREACHED_PASSWORD_SAMPLES[0]);
    expect(res.reasons).toContain('breached');
  });
});
