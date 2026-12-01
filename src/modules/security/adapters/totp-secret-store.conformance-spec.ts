/**
 * @file TOTP secret store port conformance spec.
 */

import { expect, it } from 'vitest';
import { definePortConformance } from '../../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../shared/testing/conformance.js';
import type { TotpSecretStorePort } from '../domain/ports/totp-secret-store.port.js';
import { TotpEnrollment } from '../domain/entities/totp-enrollment.entity.js';
import { TotpSecretStoreMemoryAdapter } from './totp-secret-store.memory.adapter.js';
import { TotpSecretStoreEncryptedAdapter } from './totp-secret-store.encrypted.adapter.js';

export function defineTotpSecretStoreConformance(
  adapters: ReadonlyArray<PortAdapterEntry<TotpSecretStorePort>>,
): void {
  definePortConformance<TotpSecretStorePort>(
    'TotpSecretStore',
    adapters,
    (getAdapter) => {
      it('saves and finds an enrollment', async () => {
        const adapter = getAdapter();
        const enrollment = TotpEnrollment.create('user-1', 'SECRET123');
        await adapter.save(enrollment);
        const found = await adapter.findByUser('user-1');
        expect(found).not.toBeNull();
        expect(found?.userId).toBe('user-1');
        expect(found?.secret).toBe('SECRET123');
        expect(found?.enabled).toBe(false);
      });

      it('returns null for missing user', async () => {
        const adapter = getAdapter();
        expect(await adapter.findByUser('missing')).toBeNull();
      });

      it('deletes an enrollment', async () => {
        const adapter = getAdapter();
        await adapter.save(TotpEnrollment.create('user-2', 'SECRET456'));
        await adapter.delete('user-2');
        expect(await adapter.findByUser('user-2')).toBeNull();
      });

      it('updates enabled flag on re-save', async () => {
        const adapter = getAdapter();
        const e = TotpEnrollment.create('user-3', 'SECRET789');
        await adapter.save(e);
        e.enable();
        await adapter.save(e);
        const found = await adapter.findByUser('user-3');
        expect(found?.enabled).toBe(true);
      });
    },
  );
}

export const defineTotpSecretStorePortConformance =
  defineTotpSecretStoreConformance;
export const runTotpSecretStoreConformance = defineTotpSecretStoreConformance;

defineTotpSecretStoreConformance([
  {
    name: 'Memory',
    create: () => new TotpSecretStoreMemoryAdapter(),
  },
  {
    name: 'Encrypted',
    create: () =>
      new TotpSecretStoreEncryptedAdapter(
        new TotpSecretStoreMemoryAdapter(),
        {
          encrypt: async (v: string) => `enc:${v}`,
          decrypt: async (v: string) => v.replace(/^enc:/, ''),
        },
      ),
  },
]);