/**
 * @file Tests for encryption keyring config.
 */

import { describe, expect, it } from 'vitest';
import { encryptionConfig } from './encryption.config.js';

const b64 = (n: number) => Buffer.alloc(32, n).toString('base64');

function withEnv(overrides: Record<string, string | undefined>, fn: () => void): void {
  const saved = { ...process.env };
  Object.assign(process.env, overrides);
  for (const [k, v] of Object.entries(overrides)) {
    if (v === undefined) delete process.env[k];
  }
  try {
    fn();
  } finally {
    process.env = saved as NodeJS.ProcessEnv;
  }
}

describe('encryptionConfig', () => {
  it('loads a valid keyring', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_KEYS: JSON.stringify([
          { kid: 'v1', key: b64(1) },
          { kid: 'v2', key: b64(2) },
        ]),
      },
      () => {
        const cfg = (encryptionConfig as unknown as () => import('./encryption.config.js').EncryptionConfig)();
        expect(cfg.activeKid).toBe('v1');
        expect(Object.keys(cfg.keys)).toEqual(['v1', 'v2']);
      },
    );
  });

  it('rejects unknown activeKid', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v9',
        ENCRYPTION_KEYS: JSON.stringify([{ kid: 'v1', key: b64(1) }]),
      },
      () => {
        expect(() => encryptionConfig()).toThrow(/activeKid|not found|invalid/i);
      },
    );
  });

  it('rejects short/invalid key material', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_KEYS: JSON.stringify([{ kid: 'v1', key: Buffer.alloc(16).toString('base64') }]),
      },
      () => {
        expect(() => encryptionConfig()).toThrow(/32 bytes|validation/i);
      },
    );
  });
});
