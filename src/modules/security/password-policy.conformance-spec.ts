/**
 * @file Password policy port conformance spec.
 */

import { expect } from 'vitest';
import { definePortConformance } from '../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../shared/testing/conformance.js';
import type {
  PasswordPolicyPort,
  PasswordPolicyResult,
} from './domain/ports/password-policy.port.js';

export function definePasswordPolicyConformance(
  adapters: ReadonlyArray<PortAdapterEntry<PasswordPolicyPort>>,
): void {
  definePortConformance<PasswordPolicyPort>(
    'PasswordPolicy',
    adapters,
    (getAdapter) => {
      it('returns a result object', async () => {
        const adapter = getAdapter();
        const result = await adapter.check('password123');
        expect(result).toBeDefined();
        expect(typeof result.ok).toBe('boolean');
        expect(Array.isArray(result.reasons)).toBe(true);
      });

      it('rejects too-short passwords', async () => {
        const adapter = getAdapter();
        const result = await adapter.check('short');
        expect(result.ok).toBe(false);
        expect(result.reasons).toContain('too-short');
      });

      it('accepts a strong password', async () => {
        const adapter = getAdapter();
        const result = await adapter.check('Str0ng!Passw0rd-12345');
        expect(result.ok).toBe(true);
      });
    },
  );
}
