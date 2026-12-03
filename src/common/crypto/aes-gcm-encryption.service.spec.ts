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
    });
    const envelope = await svc.encrypt('secret-value');
    await expect(svc.decrypt(envelope)).resolves.toBe('secret-value');
    expect(envelope.kid).toBe('v1');
  });

  it('uses a fresh random IV per encryption', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1 },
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
});
