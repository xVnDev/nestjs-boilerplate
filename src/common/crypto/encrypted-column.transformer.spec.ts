/**
 * @file Encrypted column transformer spec.
 */

import { describe, expect, it, vi } from 'vitest';
import {
  EncryptedColumnTransformer,
  clearEncryptedColumnService,
  registerEncryptedColumnService,
} from './encrypted-column.transformer.js';

describe('EncryptedColumnTransformer', () => {
  function makeEncryption() {
    return {
      encryptSync: vi.fn((plaintext: string) => ({
        kid: 'v1',
        iv: 'iv',
        authTag: 'tag',
        ciphertext: Buffer.from(plaintext, 'utf8').toString('base64'),
      })),
      decryptSync: vi.fn((envelope: { ciphertext: string }) =>
        Buffer.from(envelope.ciphertext, 'base64').toString('utf8'),
      ),
    };
  }

  it('round-trips a faker-like plaintext through to/from', () => {
    const encryption = makeEncryption();
    const transformer = new EncryptedColumnTransformer(encryption);
    const plaintext = 'alice.4a9c@example.test';

    const stored = transformer.to(plaintext);
    expect(stored).not.toBeNull();
    const envelope = JSON.parse(stored as string) as Record<string, unknown>;

    expect(envelope).toMatchObject({
      kid: 'v1',
      iv: 'iv',
      authTag: 'tag',
    });
    expect(typeof envelope.ciphertext).toBe('string');
    expect(stored).not.toContain(plaintext);
    expect(transformer.from(stored as string)).toBe(plaintext);
    expect(encryption.encryptSync).toHaveBeenCalledWith(plaintext);
  });

  it('to() returns envelope JSON and passes through serialized envelopes', () => {
    const transformer = new EncryptedColumnTransformer(makeEncryption());
    const envelope = { kid: 'v1', iv: 'i', authTag: 't', ciphertext: 'c' };
    expect(transformer.to(envelope)).toBe(JSON.stringify(envelope));
    expect(transformer.to(JSON.stringify(envelope))).toBe(
      JSON.stringify(envelope),
    );
    expect(transformer.to(null)).toBeNull();
  });

  it('from() returns plaintext and tolerates legacy/plaintext values', () => {
    const transformer = new EncryptedColumnTransformer(makeEncryption());
    const stored = JSON.stringify({
      kid: 'v1',
      iv: 'i',
      authTag: 't',
      ciphertext: Buffer.from('ok', 'utf8').toString('base64'),
    });
    expect(transformer.from(stored)).toBe('ok');
    expect(transformer.from('legacy-plain')).toBe('legacy-plain');
    expect(transformer.from(JSON.stringify({ kid: 'v1' }))).toBe(
      JSON.stringify({ kid: 'v1' }),
    );
    expect(transformer.from(null)).toBeNull();
  });

  it('uses registered service when no instance service provided', () => {
    const encryption = makeEncryption();
    registerEncryptedColumnService(encryption);
    try {
      const transformer = new EncryptedColumnTransformer();
      const stored = transformer.to('hello');
      expect(transformer.from(stored)).toBe('hello');
    } finally {
      clearEncryptedColumnService();
    }
  });

  it('throws when service is not registered', () => {
    clearEncryptedColumnService();
    expect(() => new EncryptedColumnTransformer().to('x')).toThrow(
      /not registered/,
    );
  });

  it('rejects invalid encrypted column values', () => {
    const transformer = new EncryptedColumnTransformer(makeEncryption());
    expect(() => transformer.to(123 as any)).toThrow(
      /Invalid encrypted column value/,
    );
  });
});
