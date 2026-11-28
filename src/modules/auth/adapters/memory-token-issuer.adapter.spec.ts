/**
 * @file Unit tests for the in-memory token issuer adapter.
 */

import { describe, expect, it } from 'vitest';
import { MemoryTokenIssuerAdapter } from './memory-token-issuer.adapter.js';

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
      const adapter = new MemoryTokenIssuerAdapter({ kid: 'k', accessTtl: ttl });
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
    const bad = Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64url');
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects an expired token', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    parsed.exp = Date.now() - 1000;
    const bad = Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64url');
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects an invalid signature', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    const token = await adapter.issueAccessToken({ sub: 'x', userId: 'y' });
    const parsed = JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
    parsed.payload.sub = 'tampered';
    const bad = Buffer.from(JSON.stringify(parsed), 'utf8').toString('base64url');
    await expect(adapter.verify(bad)).rejects.toThrow();
  });

  it('rejects an unknown token string', async () => {
    const adapter = new MemoryTokenIssuerAdapter({ kid: 'k' });
    await expect(adapter.verify('not-a-token')).rejects.toThrow();
  });
});
