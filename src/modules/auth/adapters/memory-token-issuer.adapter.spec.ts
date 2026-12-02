/**
 * @file Unit tests for the in-memory token issuer adapter.
 */

import { describe, expect, it } from 'vitest';
import {
  MemoryTokenIssuerAdapter,
  ttlToMs,
} from './memory-token-issuer.adapter.js';

describe('MemoryTokenIssuerAdapter', () => {
  it('uses defaults and round-trips a payload', async () => {
    const adapter = new MemoryTokenIssuerAdapter();
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    const verified = await adapter.verify(token);
    expect(verified.sub).toBe('x');
    expect(verified.userId).toBe('y');
  });

  it('accepts custom config', async () => {
    const adapter = new MemoryTokenIssuerAdapter({
      kid: 'custom-kid',
      accessTtl: '15m',
      refreshTtl: '7d',
    });
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    const verified = await adapter.verify(token);
    expect(verified.sub).toBe('x');
  });

  it('issues a refresh token', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const token = await adapter.issueRefreshToken({ sub: 'x', userId: 'y' });
    expect(typeof token).toBe('string');
  });

  for (const ttl of ['1ms', '1s', '1m', '1h', '1d', '5x']) {
    it(`issues an access token with ttl ${ttl}`, async () => {
      const adapter = new MemoryTokenIssuerAdapter({
        kid: 'k',
        accessTtl: ttl,
      });
      const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
      expect(typeof token).toBe('string');
    });
  }

  it('rejects a tampered token', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    await expect(adapter.verify(`${token}x`)).rejects.toThrow();
  });

  it('rejects malformed JSON', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const bad = Buffer.from('{bad', 'utf8').toString('base64url');
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects a token with missing fields', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const bad = Buffer.from(JSON.stringify({}), 'utf8').toString('base64url');
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects an unknown kid', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    parsed.kid = 'other-kid';
    const bad = Buffer.from(JSON.stringify(parsed), 'utf8').toString(
      'base64url',
    );
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects an expired token', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    parsed.exp = Date.now() - 1000;
    const bad = Buffer.from(JSON.stringify(parsed), 'utf8').toString(
      'base64url',
    );
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects an invalid signature', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    parsed.payload.sub = 'tampered';
    const bad = Buffer.from(JSON.stringify(parsed), 'utf8').toString(
      'base64url',
    );
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects an unknown token string', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    await expect(adapter.verify('not-a-token')).rejects.toThrow();
  });

  it('issues and verifies access and refresh tokens', async () => {
    const adapter = new MemoryTokenIssuerAdapter({
      kid: 'memory-kid',
      accessTtl: '15m',
      refreshTtl: '7d',
    });
    const payload = { sub: 'sub-1', userId: 'user-1' };

    const access = await adapter.issueAccessToken(payload);
    const refresh = await adapter.issueRefreshToken(payload);

    expect(await adapter.verify(access)).toMatchObject(payload);
    expect(await adapter.verify(refresh)).toMatchObject(payload);
  });

  it('rejects a token with an unknown kid', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'memory-kid' });
    const token = Buffer.from(
      JSON.stringify({
        kid: 'other-kid',
        payload: { sub: 'x', userId: 'y' },
        exp: Date.now() + 100000,
        iat: Date.now(),
        sig: 'bad',
      }),
    ).toString('base64url');

    await expect(adapter.verify(token)).rejects.toThrow();
  });

  it('rejects an expired token', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'memory-kid' });
    const payload = { sub: 'x', userId: 'y' };
    const iat = Date.now() - 200000;
    const exp = iat + 1000;
    const sig = (adapter as any).sign('memory-kid', payload, exp);
    const token = Buffer.from(
      JSON.stringify({ kid: 'memory-kid', payload, exp, iat, sig }),
    ).toString('base64url');

    await expect(adapter.verify(token)).rejects.toThrow();
  });

  it('rejects a token with an invalid signature', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'memory-kid' });
    const payload = { sub: 'x', userId: 'y' };
    const iat = Date.now();
    const exp = iat + 100000;
    const token = Buffer.from(
      JSON.stringify({
        kid: 'memory-kid',
        payload,
        exp,
        iat,
        sig: 'bad-signature',
      }),
    ).toString('base64url');

    await expect(adapter.verify(token)).rejects.toThrow();
  });

  it('rejects a malformed token', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'memory-kid' });
    await expect(adapter.verify('not-a-token')).rejects.toThrow();
  });

  it('covers ttl units', async () => {
    const msAdapter = new MemoryTokenIssuerAdapter({
      kid: 'memory-kid',
      accessTtl: '1ms',
    });
    const sAdapter = new MemoryTokenIssuerAdapter({
      kid: 'memory-kid',
      accessTtl: '2s',
    });
    const hAdapter = new MemoryTokenIssuerAdapter({
      kid: 'memory-kid',
      accessTtl: '1h',
    });
    const dAdapter = new MemoryTokenIssuerAdapter({
      kid: 'memory-kid',
      accessTtl: '2d',
    });
    const defaultAdapter = new MemoryTokenIssuerAdapter({
      kid: 'memory-kid',
      accessTtl: '5x',
    });

    const msToken = await msAdapter.issueAccessToken({ sub: 's', userId: 'u' });
    const sToken = await sAdapter.issueAccessToken({ sub: 's', userId: 'u' });
    const hToken = await hAdapter.issueAccessToken({ sub: 's', userId: 'u' });
    const dToken = await dAdapter.issueAccessToken({ sub: 's', userId: 'u' });
    const defaultToken = await defaultAdapter.issueAccessToken({
      sub: 's',
      userId: 'u',
    });

    expect(typeof msToken).toBe('string');
    expect(typeof sToken).toBe('string');
    expect(typeof hToken).toBe('string');
    expect(typeof dToken).toBe('string');
    expect(typeof defaultToken).toBe('string');
  });

  it('rejects an invalid token shape', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'memory-kid' });
    const token = Buffer.from(JSON.stringify({ foo: 'bar' })).toString(
      'base64url',
    );
    await expect(adapter.verify(token)).rejects.toThrow();
  });

  it('covers ttlToMs directly', () => {
    expect(ttlToMs('1ms')).toBe(1);
    expect(ttlToMs('2s')).toBe(2000);
    expect(ttlToMs('3m')).toBe(180000);
    expect(ttlToMs('4h')).toBe(14400000);
    expect(ttlToMs('5d')).toBe(432000000);
    expect(ttlToMs('5x')).toBe(900000);
    expect(ttlToMs('bad')).toBe(900000);
  });
});

describe('MemoryTokenIssuerAdapter did (device id) claim', () => {
  it('embeds did in access and refresh tokens without a format rewrite', async () => {
    const adapter = new MemoryTokenIssuerAdapter();
    const payload = { sub: 'x', userId: 'y', did: 'device-1' };
    const access = await adapter.issueAccessToken(payload);
    const refresh = await adapter.issueRefreshToken(payload);
    expect((await adapter.verify(access)).did).toBe('device-1');
    expect((await adapter.verify(refresh)).did).toBe('device-1');
    // no token-format rewrite: shape unchanged, only an extra claim
    expect((await adapter.verify(access)).sub).toBe('x');
  });

  it('omits did when not provided (legacy token)', async () => {
    const adapter = new MemoryTokenIssuerAdapter();
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    expect((await adapter.verify(token)).did).toBeUndefined();
  });
});
