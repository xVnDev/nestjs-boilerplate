/**
 * @file In-memory password policy adapter spec.
 */

import { describe } from 'vitest';
import { definePasswordPolicyConformance } from '../domain/ports/password-policy.conformance-spec.js';
import { PasswordPolicyMemoryAdapter } from './password-policy.memory.adapter.js';

definePasswordPolicyConformance([
  { name: 'memory', create: () => new PasswordPolicyMemoryAdapter() },
]);

describe('PasswordPolicyMemoryAdapter extra', () => {
  it('placeholder', () => {
    // conformance covers behaviour
  });
});