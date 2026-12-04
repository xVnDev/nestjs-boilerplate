/**
 * @file Tests for encryption keyring config.
 */

import { describe, expect, it } from 'vitest';
import { encryptionConfig } from './encryption.config.js';

const b64 = (n: number) => Buffer.alloc(32, n).toString('base64');

function withEnv(
  overrides: Record<string, string | undefined>,
  fn: () => void,
): void {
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
        ENCRYPTION_BLIND_INDEX_KEY: b64(1),
        ENCRYPTION_KEYS: JSON.stringify([
          { kid: 'v1', key: b64(1) },
          { kid: 'v2', key: b64(2) },
        ]),
      },
      () => {
        const cfg = (
          encryptionConfig as unknown as () => import('./encryption.config.js').EncryptionConfig
        )();
        expect(cfg.activeKid).toBe('v1');
        expect(Object.keys(cfg.keys)).toEqual(['v1', 'v2']);
        expect(cfg.blindIndexKey).toBe(b64(1));
      },
    );
  });

  it('rejects unknown activeKid', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v9',
        ENCRYPTION_BLIND_INDEX_KEY: b64(1),
        ENCRYPTION_KEYS: JSON.stringify([{ kid: 'v1', key: b64(1) }]),
      },
      () => {
        expect(() => encryptionConfig()).toThrow(
          /activeKid|not found|invalid/i,
        );
      },
    );
  });

  it('rejects short/invalid key material', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_BLIND_INDEX_KEY: b64(1),
        ENCRYPTION_KEYS: JSON.stringify([
          { kid: 'v1', key: Buffer.alloc(16).toString('base64') },
        ]),
      },
      () => {
        expect(() => encryptionConfig()).toThrow(/32 bytes|validation/i);
      },
    );
  });

  it('rejects duplicate kids', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_BLIND_INDEX_KEY: b64(1),
        ENCRYPTION_KEYS: JSON.stringify([
          { kid: 'v1', key: b64(1) },
          { kid: 'v1', key: b64(2) },
        ]),
      },
      () => {
        expect(() => encryptionConfig()).toThrow(/duplicate|invalid/i);
      },
    );
  });

  it('accepts object map format', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'k2',
        ENCRYPTION_BLIND_INDEX_KEY: b64(1),
        ENCRYPTION_KEYS: JSON.stringify({ k1: b64(1), k2: b64(2) }),
      },
      () => {
        const cfg = (
          encryptionConfig as unknown as () => import('./encryption.config.js').EncryptionConfig
        )();
        expect(cfg.activeKid).toBe('k2');
        expect(cfg.keys.k1).toBe(b64(1));
      },
    );
  });

  it('rejects invalid ENCRYPTION_KEYS format', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_BLIND_INDEX_KEY: b64(1),
        ENCRYPTION_KEYS: '"not-an-object"',
      },
      () => {
        expect(() => encryptionConfig()).toThrow(/JSON array or object/i);
      },
    );
  });

  it('falls back to ENCRYPTION_KEY when ENCRYPTION_KEYS is empty', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: undefined,
        ENCRYPTION_KEYS: '',
        ENCRYPTION_BLIND_INDEX_KEY: b64(7),
        ENCRYPTION_KEY: b64(7),
      },
      () => {
        const cfg = (
          encryptionConfig as unknown as () => import('./encryption.config.js').EncryptionConfig
        )();
        expect(cfg.activeKid).toBe('v1');
        expect(cfg.keys.v1).toBe(b64(7));
      },
    );
  });

  it('falls back when ENCRYPTION_KEYS is undefined', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_KEYS: undefined,
        ENCRYPTION_BLIND_INDEX_KEY: b64(8),
        ENCRYPTION_KEY: b64(8),
      },
      () => {
        const cfg = (
          encryptionConfig as unknown as () => import('./encryption.config.js').EncryptionConfig
        )();
        expect(cfg.keys.v1).toBe(b64(8));
      },
    );
  });

  it('treats ENCRYPTION_KEY undefined as invalid fallback', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_KEYS: undefined,
        ENCRYPTION_KEY: undefined,
      },
      () => {
        expect(() => encryptionConfig()).toThrow(/32 bytes|validation/i);
      },
    );
  });

  it('treats whitespace ENCRYPTION_KEYS as empty', () => {
    withEnv(
      {
        ENCRYPTION_ACTIVE_KID: 'v1',
        ENCRYPTION_KEYS: '   ',
        ENCRYPTION_BLIND_INDEX_KEY: b64(9),
        ENCRYPTION_KEY: b64(9),
      },
      () => {
        const cfg = (
          encryptionConfig as unknown as () => import('./encryption.config.js').EncryptionConfig
        )();
        expect(cfg.keys.v1).toBe(b64(9));
      },
    );
  });
});
