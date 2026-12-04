/**
 * @file AES-256-GCM encryption service spec.
 */

import { describe, expect, it } from 'vitest';
import { AesGcmEncryptionService } from './aes-gcm-encryption.service.js';

const KEY_V1 = Buffer.alloc(32, 1).toString('base64');
const KEY_V2 = Buffer.alloc(32, 2).toString('base64');

describe('AesGcmEncryptionService', () => {
  it('round-trips plaintext', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1 },
      blindIndexKey: KEY_V1,
    });
    const envelope = await svc.encrypt('secret-value');
    await expect(svc.decrypt(envelope)).resolves.toBe('secret-value');
    expect(envelope.kid).toBe('v1');
  });

  it('uses a fresh random IV per encryption', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1 },
      blindIndexKey: KEY_V1,
    });
    const a = await svc.encrypt('same');
    const b = await svc.encrypt('same');
    expect(a.iv).not.toBe(b.iv);
    expect(a.ciphertext).not.toBe(b.ciphertext);
  });

  it('decrypts v1 envelope after rotating active kid to v2', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1, v2: KEY_V2 },
      blindIndexKey: KEY_V1,
    });
    const v1Envelope = await svc.encrypt('legacy');
    svc.rotateActiveKid('v2');
    const v2Envelope = await svc.encrypt('fresh');
    await expect(svc.decrypt(v1Envelope)).resolves.toBe('legacy');
    await expect(svc.decrypt(v2Envelope)).resolves.toBe('fresh');
    expect(v2Envelope.kid).toBe('v2');
  });

  it('throws on tampered ciphertext or auth tag', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1 },
      blindIndexKey: KEY_V1,
    });
    const envelope = await svc.encrypt('sensitive');
    await expect(
      svc.decrypt({
        ...envelope,
        ciphertext: Buffer.from('tampered').toString('base64'),
      }),
    ).rejects.toThrow();
    await expect(
      svc.decrypt({
        ...envelope,
        authTag: Buffer.alloc(16, 9).toString('base64'),
      }),
    ).rejects.toThrow();
  });

  it('rejects constructor with missing active key', () => {
    expect(
      () =>
        new AesGcmEncryptionService({
          activeKid: 'v9',
          keys: { v1: KEY_V1 },
          blindIndexKey: KEY_V1,
        }),
    ).toThrow(/Active encryption key not found/);
  });

  it('rejects invalid key length', () => {
    expect(
      () =>
        new AesGcmEncryptionService({
          activeKid: 'v1',
          keys: { v1: Buffer.alloc(16).toString('base64') },
          blindIndexKey: KEY_V1,
        }),
    ).toThrow(/Invalid encryption key length/);
  });

  it('rejects decrypt for unknown kid', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1 },
      blindIndexKey: KEY_V1,
    });
    await expect(
      svc.decrypt({ kid: 'missing', iv: 'a', authTag: 'b', ciphertext: 'c' }),
    ).rejects.toThrow(/Encryption key not found/);
  });

  it('rejects rotation to unknown kid', () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1 },
      blindIndexKey: KEY_V1,
    });
    expect(() => svc.rotateActiveKid('v2')).toThrow(/Rotation key not found/);
  });
});
