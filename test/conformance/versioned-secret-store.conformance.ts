/**
 * @file Versioned secret store port conformance suite.
 *
 * One shared spec body runs unchanged against every adapter, including the
 * in-memory fallback and the encrypted persistent adapter.
 */

import { expect, it } from 'vitest';
import { definePortConformance } from '../../src/modules/shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../src/modules/shared/testing/conformance.js';
import type { VersionedSecretStore } from '../../src/modules/security/domain/ports/versioned-secret-store.port.js';

const PURPOSE = 'conformance';

/**
 * Registers the shared conformance suite for the supplied adapters.
 *
 * @param adapters - Named adapter factories producing fresh instances.
 */
export function defineVersionedSecretStoreConformance(
  adapters: ReadonlyArray<PortAdapterEntry<VersionedSecretStore>>,
): void {
  definePortConformance<VersionedSecretStore>(
    'VersionedSecretStore',
    adapters,
    (getAdapter) => {
      it('returns null before the first rotation', async () => {
        const adapter = getAdapter();
        expect(await adapter.getActive(PURPOSE)).toBeNull();
        expect(await adapter.get(1, PURPOSE)).toBeNull();
      });

      it('rotates to monotonic versions and keeps the newest active', async () => {
        const adapter = getAdapter();
        const first = await adapter.rotate('first-value', PURPOSE);
        const second = await adapter.rotate('second-value', PURPOSE);

        expect(first.version).toBe(1);
        expect(second.version).toBe(2);
        expect(second.isActive).toBe(true);
        expect((await adapter.getActive(PURPOSE))?.version).toBe(2);
        expect((await adapter.get(1, PURPOSE))?.isActive).toBe(false);
      });

      it('keeps old and new versions readable during coexistence', async () => {
        const adapter = getAdapter();
        await adapter.rotate('old-value', PURPOSE);
        await adapter.rotate('new-value', PURPOSE);

        expect((await adapter.get(1, PURPOSE))?.value).toBe('old-value');
        expect((await adapter.get(2, PURPOSE))?.value).toBe('new-value');
        expect((await adapter.getActive(PURPOSE))?.value).toBe('new-value');
      });

      it('retires only the requested old version', async () => {
        const adapter = getAdapter();
        await adapter.rotate('old-value', PURPOSE);
        await adapter.rotate('new-value', PURPOSE);
        await adapter.retire(1, PURPOSE);

        expect(await adapter.get(1, PURPOSE)).toBeNull();
        expect((await adapter.getActive(PURPOSE))?.value).toBe('new-value');
      });

      it('ignores an unknown version and keeps purposes isolated', async () => {
        const adapter = getAdapter();
        await adapter.rotate('signing-value', 'signing');
        await adapter.rotate('encryption-value', 'encryption');

        expect(await adapter.get(99, 'signing')).toBeNull();
        expect((await adapter.getActive('signing'))?.value).toBe(
          'signing-value',
        );
        expect((await adapter.getActive('encryption'))?.value).toBe(
          'encryption-value',
        );
      });

      it('does not expose mutable references to stored secrets', async () => {
        const adapter = getAdapter();
        const rotated = await adapter.rotate('original-value', PURPOSE);
        (rotated as { value: string }).value = 'mutated-value';

        expect((await adapter.get(rotated.version, PURPOSE))?.value).toBe(
          'original-value',
        );
      });
    },
  );
}
