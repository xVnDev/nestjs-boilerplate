import { describe, expect, it } from 'vitest';
import { TotpSecretStoreMemoryAdapter } from './totp-secret-store.memory.adapter.js';

describe('TotpSecretStoreMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new TotpSecretStoreMemoryAdapter()).toBeDefined();
  });
});
