/**
 * @file Conformance spec for EncryptionService implementations.
 */

import { expect } from 'vitest';
import { definePortConformance } from '../../modules/shared/testing/conformance.js';
import { encryptionServiceMemoryAdapter } from '../../modules/shared/testing/fixtures/memory-adapters.js';
import { AesGcmEncryptionService } from './aes-gcm-encryption.service.js';

const KEY_V1 = Buffer.alloc(32, 3).toString('base64');

definePortConformance(
  'EncryptionService',
  [
    encryptionServiceMemoryAdapter,
    {
      name: 'aes-gcm',
      create: () =>
        new AesGcmEncryptionService({
          activeKid: 'v1',
          keys: { v1: KEY_V1 },
          blindIndexKey: KEY_V1,
        }),
    },
  ],
  (getAdapter) => {
    it('round-trips a value through an envelope', async () => {
      const adapter = getAdapter();
      const cipher = await adapter.encrypt('plain');
      expect(cipher).toHaveProperty('kid');
      expect(cipher).toHaveProperty('iv');
      expect(cipher).toHaveProperty('authTag');
      expect(cipher).toHaveProperty('ciphertext');
      expect(await adapter.decrypt(cipher)).toBe('plain');
    });
  },
);
