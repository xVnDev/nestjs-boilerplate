/**
 * @file Unit tests and conformance for the in-memory versioned secret store.
 */

import { describe, expect, it } from 'vitest';
import { defineVersionedSecretStoreConformance } from '../../../../test/conformance/versioned-secret-store.conformance.js';
import { VersionedSecretStoreMemoryAdapter } from './versioned-secret-store.memory.adapter.js';

defineVersionedSecretStoreConformance([
  {
    name: 'InMemory',
    create: () => new VersionedSecretStoreMemoryAdapter(),
  },
]);

describe('VersionedSecretStoreMemoryAdapter', () => {
  it('promotes the newest remaining version when the active one is retired', async () => {
    const store = new VersionedSecretStoreMemoryAdapter();
    await store.rotate('v1', 'signing');
    await store.rotate('v2', 'signing');
    await store.rotate('v3', 'signing');

    await store.retire(3, 'signing');

    expect((await store.getActive('signing'))?.version).toBe(2);
    expect((await store.get(2, 'signing'))?.isActive).toBe(true);
  });

  it('is a no-op for an unknown purpose or version', async () => {
    const store = new VersionedSecretStoreMemoryAdapter();
    await store.retire(1, 'missing');
    await store.rotate('v1', 'signing');
    await store.retire(99, 'signing');

    expect((await store.getActive('signing'))?.value).toBe('v1');
  });

  it('keeps rotations isolated per purpose', async () => {
    const store = new VersionedSecretStoreMemoryAdapter();
    await store.rotate('signing-value', 'signing');
    await store.rotate('encryption-value', 'encryption');

    expect((await store.getActive('signing'))?.value).toBe('signing-value');
    expect((await store.getActive('encryption'))?.value).toBe(
      'encryption-value',
    );
    expect((await store.get(1, 'signing'))?.value).toBe('signing-value');
    expect((await store.get(1, 'encryption'))?.value).toBe('encryption-value');
  });

  it('leaves no active version when the only version is retired', async () => {
    const store = new VersionedSecretStoreMemoryAdapter();
    await store.rotate('only', 'signing');
    await store.retire(1, 'signing');

    expect(await store.getActive('signing')).toBeNull();
    expect(await store.get(1, 'signing')).toBeNull();
  });

  it('uses the default purpose when callers omit it', async () => {
    const store = new VersionedSecretStoreMemoryAdapter();
    await store.rotate('default-secret');

    expect((await store.getActive())?.value).toBe('default-secret');
    expect((await store.get(1))?.value).toBe('default-secret');
  });
});
