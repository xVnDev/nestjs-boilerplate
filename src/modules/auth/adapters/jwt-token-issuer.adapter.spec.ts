/**
 * @file Unit tests for the JWT token issuer adapter.
 */

import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { KeyRegistryAdapter } from './key-registry.adapter.js';
import { JwtTokenIssuerAdapter } from './jwt-token-issuer.adapter.js';

describe('JwtTokenIssuerAdapter', () => {
  function makeRegistry() {
    const dir = mkdtempSync(join(tmpdir(), 'jwt-keys-'));
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
    });
    const privatePath = join(dir, 'private.pem');
    const publicPath = join(dir, 'public.pem');
    writeFileSync(
      privatePath,
      privateKey.export({ type: 'pkcs8', format: 'pem' }),
    );
    writeFileSync(
      publicPath,
      publicKey.export({ type: 'spki', format: 'pem' }),
    );
    const registry = new KeyRegistryAdapter({
      privateKeyPath: privatePath,
      publicKeyPath: publicPath,
    });
    return { registry, dir, privateKey };
  }

  it('issues RS256 tokens with a kid and round-trips the payload', async () => {
    const { registry, dir } = makeRegistry();
    const adapter = new JwtTokenIssuerAdapter(registry, {
      issuer: 'iss',
      audience: 'aud',
      accessTtl: '15m',
      refreshTtl: '7d',
    });

    const payload = { sub: 'sub-1', userId: 'user-1', roles: ['user'] };
    const accessToken = await adapter.issueAccessToken(payload);
    const refreshToken = await adapter.issueRefreshToken(payload);

    const accessHeader = JSON.parse(
      Buffer.from(accessToken.split('.')[0], 'base64url').toString(),
    );
    expect(accessHeader.alg).toBe('RS256');
    expect(accessHeader.kid).toBe(registry.getCurrentKid());

    const verified = await adapter.verify(accessToken);
    expect(verified.sub).toBe('sub-1');
    expect(verified.userId).toBe('user-1');

    expect(typeof refreshToken).toBe('string');

    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects an unknown kid', async () => {
    const { registry, dir, privateKey } = makeRegistry();
    const adapter = new JwtTokenIssuerAdapter(registry, {
      issuer: 'iss',
      audience: 'aud',
    });
    const token = jwt.sign({ sub: 'x', userId: 'y' }, privateKey, {
      algorithm: 'RS256',
      keyid: 'unknown-kid',
      issuer: 'iss',
      audience: 'aud',
    });

    await expect(adapter.verify(token)).rejects.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects an HS256-swapped token', async () => {
    const { registry, dir } = makeRegistry();
    const adapter = new JwtTokenIssuerAdapter(registry, {
      issuer: 'iss',
      audience: 'aud',
    });
    const token = jwt.sign({ sub: 'x', userId: 'y' }, 'secret', {
      algorithm: 'HS256',
    });

    await expect(adapter.verify(token)).rejects.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects an expired token', async () => {
    const { registry, dir, privateKey } = makeRegistry();
    const adapter = new JwtTokenIssuerAdapter(registry, {
      issuer: 'iss',
      audience: 'aud',
    });
    const kid = registry.getCurrentKid();
    const token = jwt.sign({ sub: 'x', userId: 'y' }, privateKey, {
      algorithm: 'RS256',
      keyid: kid,
      issuer: 'iss',
      audience: 'aud',
      expiresIn: '-1s',
    });

    await expect(adapter.verify(token)).rejects.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects a token with mismatched issuer or audience', async () => {
    const { registry, dir, privateKey } = makeRegistry();
    const adapter = new JwtTokenIssuerAdapter(registry, {
      issuer: 'iss',
      audience: 'aud',
    });
    const kid = registry.getCurrentKid();
    const token = jwt.sign({ sub: 'x', userId: 'y' }, privateKey, {
      algorithm: 'RS256',
      keyid: kid,
      issuer: 'wrong-iss',
      audience: 'wrong-aud',
    });

    await expect(adapter.verify(token)).rejects.toThrow();
    rmSync(dir, { recursive: true, force: true });
  });
});
