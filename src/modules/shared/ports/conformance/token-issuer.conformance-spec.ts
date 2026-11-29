/**
 * @file TOKEN_ISSUER conformance spec.
 */

import { expect } from 'vitest';
import { definePortConformance } from '../../testing/conformance.js';
import type { TokenIssuer } from '../../ports/token-issuer.port.js';
import { MemoryTokenIssuerAdapter } from '../../../auth/adapters/memory-token-issuer.adapter.js';
import { JwtTokenIssuerAdapter } from '../../../auth/adapters/jwt-token-issuer.adapter.js';
import { KeyRegistryAdapter } from '../../../auth/adapters/key-registry.adapter.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';

const memoryAdapter = {
  name: 'memory',
  create: () =>
    new MemoryTokenIssuerAdapter({ kid: 'memory-kid', accessTtl: '15m' }),
};

const dir = mkdtempSync(join(tmpdir(), 'conformance-keys-'));
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const privatePath = join(dir, 'private.pem');
const publicPath = join(dir, 'public.pem');
writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
writeFileSync(publicPath, publicKey.export({ type: 'spki', format: 'pem' }));
const registry = new KeyRegistryAdapter({
  privateKeyPath: privatePath,
  publicKeyPath: publicPath,
});

const jwtAdapter = {
  name: 'jwt',
  create: () =>
    new JwtTokenIssuerAdapter(registry, {
      issuer: 'iss',
      audience: 'aud',
      accessTtl: '15m',
      refreshTtl: '7d',
    }),
};

function extractKid(token: string): string | undefined {
  if (token.includes('.')) {
    try {
      return JSON.parse(
        Buffer.from(token.split('.')[0], 'base64url').toString('utf8'),
      ).kid;
    } catch {
      return undefined;
    }
  }
  try {
    return JSON.parse(Buffer.from(token, 'base64url').toString('utf8')).kid;
  } catch {
    return undefined;
  }
}

function extractExp(token: string): number | undefined {
  if (token.includes('.')) {
    try {
      const payload = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
      );
      return typeof payload.exp === 'number' ? payload.exp : undefined;
    } catch {
      return undefined;
    }
  }
  try {
    return JSON.parse(Buffer.from(token, 'base64url').toString('utf8')).exp;
  } catch {
    return undefined;
  }
}

definePortConformance<TokenIssuer>(
  'TokenIssuer',
  [memoryAdapter, jwtAdapter],
  (getAdapter) => {
    it('round-trips a payload', async () => {
      const adapter = getAdapter();
      const payload = {
        sub: 'sub-1',
        userId: 'user-1',
        roles: ['admin', 'user'],
      };
      const token = await adapter.issueAccessToken(payload);
      const verified = await adapter.verify(token);
      expect(verified.sub).toBe(payload.sub);
      expect(verified.userId).toBe(payload.userId);
      expect(verified.roles).toEqual(payload.roles);
    });

    it('includes a kid', async () => {
      const adapter = getAdapter();
      const token = await adapter.issueAccessToken({
        sub: 'sub-1',
        userId: 'user-1',
      });
      expect(extractKid(token)).toBeTruthy();
    });

    it('includes an expiry', async () => {
      const adapter = getAdapter();
      const token = await adapter.issueAccessToken({
        sub: 'sub-1',
        userId: 'user-1',
      });
      expect(extractExp(token)).toBeTruthy();
    });

    it('rejects a tampered token', async () => {
      const adapter = getAdapter();
      const token = await adapter.issueAccessToken({
        sub: 'sub-1',
        userId: 'user-1',
      });
      const index = Math.floor(token.length / 2);
      const tampered =
        token.slice(0, index) +
        (token[index] === 'A' ? 'B' : 'A') +
        token.slice(index + 1);
      await expect(adapter.verify(tampered)).rejects.toThrow();
    });

    it('rejects an unknown token', async () => {
      const adapter = getAdapter();
      await expect(adapter.verify('not-a-token')).rejects.toThrow();
    });
  },
);

it('returns undefined for malformed tokens when extracting metadata', () => {
  expect(extractKid('not-a-token')).toBeUndefined();
  expect(extractKid('a.b')).toBeUndefined();
  expect(extractKid('!!!')).toBeUndefined();
  expect(extractExp('not-a-token')).toBeUndefined();
  expect(extractExp('a.b')).toBeUndefined();
  expect(extractExp('!!!')).toBeUndefined();
  expect(
    extractExp(
      `${Buffer.from(JSON.stringify({}), 'utf8').toString('base64url')}.${Buffer.from(
        JSON.stringify({ exp: 'x' }),
        'utf8',
      ).toString('base64url')}`,
    ),
  ).toBeUndefined();
});
