import { describe, expect, it, vi } from 'vitest';
import { TotpSecretStoreEncryptedAdapter } from './totp-secret-store.encrypted.adapter.js';
import { TotpSecretStoreMemoryAdapter } from './totp-secret-store.memory.adapter.js';
import { TotpEnrollment } from '../domain/entities/totp-enrollment.entity.js';

describe('TotpSecretStoreEncryptedAdapter', () => {
  function makeEncryption() {
    return {
      encrypt: vi.fn(async (v: string) => ({
        kid: 'k1',
        iv: 'iv',
        authTag: 'tag',
        ciphertext: Buffer.from(v, 'utf8').toString('base64'),
      })),
      decrypt: vi.fn(async (env: { ciphertext: string }) =>
        Buffer.from(env.ciphertext, 'base64').toString('utf8'),
      ),
    };
  }

  it('instantiates', () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = makeEncryption();
    expect(new TotpSecretStoreEncryptedAdapter(inner, enc)).toBeDefined();
  });

  it('stores ciphertext not plaintext', async () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = makeEncryption();
    const adapter = new TotpSecretStoreEncryptedAdapter(inner, enc);
    await adapter.save(TotpEnrollment.create('u1', 'PLAINSECRET'));
    const raw = await inner.findByUser('u1');
    expect(raw?.secret).not.toBe('PLAINSECRET');
    expect(raw?.secret).toMatch(/^enc:v1:/);
    expect(raw?.secret).not.toContain('PLAINSECRET');
  });

  it('round-trips plaintext', async () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = makeEncryption();
    const adapter = new TotpSecretStoreEncryptedAdapter(inner, enc);
    await adapter.save(TotpEnrollment.create('u2', 'PLAINSECRET2'));
    const found = await adapter.findByUser('u2');
    expect(found?.secret).toBe('PLAINSECRET2');
  });

  it('falls back to plaintext for legacy rows without an envelope', async () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = makeEncryption();
    const adapter = new TotpSecretStoreEncryptedAdapter(inner, enc);
    await inner.save(TotpEnrollment.create('u-legacy', 'LEGACYPLAINTEXT'));

    const found = await adapter.findByUser('u-legacy');

    expect(found?.secret).toBe('LEGACYPLAINTEXT');
    expect(enc.decrypt).not.toHaveBeenCalled();
  });

  it('treats a malformed envelope payload as legacy plaintext', async () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = makeEncryption();
    const adapter = new TotpSecretStoreEncryptedAdapter(inner, enc);
    const malformed = `enc:v1:${Buffer.from('not-json', 'utf8').toString('base64')}`;
    await inner.save(TotpEnrollment.create('u-malformed', malformed));

    const found = await adapter.findByUser('u-malformed');

    expect(found?.secret).toBe(malformed);
    expect(enc.decrypt).not.toHaveBeenCalled();
  });

  it('rejects tampered ciphertext', async () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = {
      encrypt: async (v: string) => ({
        kid: 'k1',
        iv: 'iv',
        authTag: 'tag',
        ciphertext: Buffer.from(v, 'utf8').toString('base64'),
      }),
      decrypt: async (env: { authTag: string; ciphertext: string }) => {
        if (env.authTag === 'tampered') throw new Error('tag mismatch');
        return Buffer.from(env.ciphertext, 'base64').toString('utf8');
      },
    };
    const adapter = new TotpSecretStoreEncryptedAdapter(inner, enc);
    await adapter.save(TotpEnrollment.create('u3', 'S3'));
    const raw = await inner.findByUser('u3');
    if (raw) {
      const payload = JSON.parse(
        Buffer.from(raw.secret.slice('enc:v1:'.length), 'base64').toString(
          'utf8',
        ),
      );
      payload.authTag = 'tampered';
      raw.secret = `enc:v1:${Buffer.from(JSON.stringify(payload), 'utf8').toString('base64')}`;
    }
    await inner.save(raw!);
    await expect(adapter.findByUser('u3')).rejects.toThrow();
  });

  it('throws when missing encryption service', () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    expect(() => new TotpSecretStoreEncryptedAdapter(inner)).toThrow();
  });

  it('skips null and undefined constructor args', () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = makeEncryption();
    expect(
      () => new TotpSecretStoreEncryptedAdapter(null, undefined, inner, enc),
    ).not.toThrow();
  });

  it('detects args regardless of order', () => {
    const inner = new TotpSecretStoreMemoryAdapter();
    const enc = makeEncryption();
    expect(new TotpSecretStoreEncryptedAdapter(enc, inner)).toBeDefined();
  });

  it('throws when missing inner store', () => {
    const enc = makeEncryption();
    expect(() => new TotpSecretStoreEncryptedAdapter(enc)).toThrow();
  });
});
