/**
 * @file Recovery code port conformance spec.
 */

import { expect, it } from 'vitest';
import { definePortConformance } from '../../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../shared/testing/conformance.js';
import type { RecoveryCodePort } from '../domain/ports/recovery-code.port.js';
import { RecoveryCodeMemoryAdapter } from './recovery-code.memory.adapter.js';

export function defineRecoveryCodeConformance(
  adapters: ReadonlyArray<PortAdapterEntry<RecoveryCodePort>>,
): void {
  definePortConformance<RecoveryCodePort>(
    'RecoveryCode',
    adapters,
    (getAdapter) => {
      it('issues N codes', async () => {
        const adapter = getAdapter();
        const codes = await adapter.issue('user-1', 3);
        expect(codes).toHaveLength(3);
        for (const c of codes) expect(typeof c).toBe('string');
      });

      it('verify accepts issued code', async () => {
        const adapter = getAdapter();
        const codes = await adapter.issue('user-2', 1);
        expect(await adapter.verify(codes[0], 'user-2')).toBe(true);
      });

      it('consume is single-use and replay fails', async () => {
        const adapter = getAdapter();
        const codes = await adapter.issue('user-3', 1);
        expect(await adapter.consume(codes[0], 'user-3')).toBe(true);
        expect(await adapter.consume(codes[0], 'user-3')).toBe(false);
        expect(await adapter.verify(codes[0], 'user-3')).toBe(false);
      });

      it('rejects unknown code', async () => {
        const adapter = getAdapter();
        await adapter.issue('user-4', 1);
        expect(await adapter.verify('nope', 'user-4')).toBe(false);
        expect(await adapter.consume('nope', 'user-4')).toBe(false);
      });

      it('missing user returns false', async () => {
        const adapter = getAdapter();
        expect(await adapter.verify('x', 'missing')).toBe(false);
        expect(await adapter.consume('x', 'missing')).toBe(false);
      });
    },
  );
}

export const defineRecoveryCodePortConformance = defineRecoveryCodeConformance;
export const runRecoveryCodeConformance = defineRecoveryCodeConformance;

defineRecoveryCodeConformance([
  {
    name: 'Memory',
    create: () => new RecoveryCodeMemoryAdapter(),
  },
]);
