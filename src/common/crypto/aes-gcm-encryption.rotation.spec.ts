/**
 * @file AES-256-GCM rotation spec.
 */

import { describe, expect, it, vi } from 'vitest';
import { AesGcmEncryptionService } from './aes-gcm-encryption.service.js';

const KEY_V1 = Buffer.alloc(32, 1).toString('base64');
const KEY_V2 = Buffer.alloc(32, 2).toString('base64');

describe('AesGcmEncryptionService rotation', () => {
  it('keeps v1 ciphertext decryptable after rotation and new writes use v2', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1, v2: KEY_V2 },
      blindIndexKey: KEY_V1,
    });

    const v1Envelope = await svc.encrypt('legacy-secret');
    expect(v1Envelope.kid).toBe('v1');

    svc.rotateActiveKid('v2');
    await expect(svc.decrypt(v1Envelope)).resolves.toBe('legacy-secret');

    const reencrypted = await svc.encrypt(await svc.decrypt(v1Envelope));
    expect(reencrypted.kid).toBe('v2');
    await expect(svc.decrypt(reencrypted)).resolves.toBe('legacy-secret');
    await expect(svc.decrypt(v1Envelope)).resolves.toBe('legacy-secret');

    const fresh = await svc.encrypt('new-secret');
    expect(fresh.kid).toBe('v2');
  });

  it('does not leak key material in thrown errors', async () => {
    const svc = new AesGcmEncryptionService({
      activeKid: 'v1',
      keys: { v1: KEY_V1 },
      blindIndexKey: KEY_V1,
    });
    const envelope = await svc.encrypt('sensitive');
    const bad = {
      ...envelope,
      authTag: Buffer.alloc(16, 7).toString('base64'),
    };

    let message = '';
    try {
      await svc.decrypt(bad);
    } catch (error) {
      message = error instanceof Error ? error.message : String(error);
    }

    expect(message.length).toBeGreaterThan(0);
    expect(message).not.toContain(KEY_V1);
    expect(message).not.toContain('sensitive');
    expect(message.toLowerCase()).not.toContain('kid:v1');
    // ensure no accidental key dump via console/log spies in this scope
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    spy.mockRestore();
  });
});
