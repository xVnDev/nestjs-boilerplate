/**
 * @file E2E coverage for signing-key rotation: tokens issued before a
 * rotation keep verifying during the grace window and fail after retirement.
 */

import { afterAll, describe, expect, it } from 'vitest';
import { createPublicKey, generateKeyPairSync } from 'node:crypto';
import type { JsonWebKey } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as jwt from 'jsonwebtoken';
import { SecretRotationService } from '../src/modules/security/application/secret-rotation.service.js';
import { VersionedSecretStoreMemoryAdapter } from '../src/modules/security/adapters/versioned-secret-store.memory.adapter.js';
import { KeyRegistryAdapter } from '../src/modules/auth/adapters/key-registry.adapter.js';
import { JwtTokenIssuerAdapter } from '../src/modules/auth/adapters/jwt-token-issuer.adapter.js';

const dir = mkdtempSync(join(tmpdir(), 'rotation-e2e-keys-'));
const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const privatePath = join(dir, 'private.pem');
const publicPath = join(dir, 'public.pem');
writeFileSync(privatePath, privateKey.export({ type: 'pkcs8', format: 'pem' }));
writeFileSync(publicPath, publicKey.export({ type: 'spki', format: 'pem' }));

function kidOf(token: string): string {
  const header = JSON.parse(
    Buffer.from(token.split('.')[0], 'base64url').toString('utf8'),
  );
  return header.kid;
}

describe('secrets rotation (e2e)', () => {
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('keeps the old kid valid during grace and rejects it after retirement', async () => {
    const registry = new KeyRegistryAdapter({
      privateKeyPath: privatePath,
      publicKeyPath: publicPath,
    });
    const store = new VersionedSecretStoreMemoryAdapter();
    const rotation = new SecretRotationService(store, { graceMs: 60_000 });
    const issuer = new JwtTokenIssuerAdapter(
      registry,
      { issuer: 'iss', audience: 'aud', accessTtl: '15m' },
      rotation,
    );

    const first = await rotation.rotateSigning(
      generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({
        type: 'pkcs8',
        format: 'pem',
      }) as string,
    );
    const oldToken = await issuer.issueAccessToken({
      sub: 'sub-old',
      userId: 'user-old',
    });

    const second = await rotation.rotateSigning(
      generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({
        type: 'pkcs8',
        format: 'pem',
      }) as string,
    );
    const newToken = await issuer.issueAccessToken({
      sub: 'sub-new',
      userId: 'user-new',
    });

    expect(kidOf(oldToken)).toMatch(new RegExp(`^v${first.version}-`));
    expect(kidOf(newToken)).toMatch(new RegExp(`^v${second.version}-`));

    const jwks = await rotation.getJwks();
    expect(jwks.keys.map((key) => key.kid)).toEqual([
      kidOf(oldToken),
      kidOf(newToken),
    ]);

    for (const token of [oldToken, newToken]) {
      const jwk = jwks.keys.find((key) => key.kid === kidOf(token))!;
      const verificationKey = createPublicKey({
        key: jwk as JsonWebKey,
        format: 'jwk',
      });
      expect(
        jwt.verify(token, verificationKey, {
          algorithms: ['RS256'],
          issuer: 'iss',
          audience: 'aud',
        }),
      ).toMatchObject({ sub: expect.any(String) });
    }

    expect((await issuer.verify(oldToken)).userId).toBe('user-old');
    expect((await issuer.verify(newToken)).userId).toBe('user-new');

    await rotation.retire(first.version);

    await expect(issuer.verify(oldToken)).rejects.toThrow();
    expect((await issuer.verify(newToken)).userId).toBe('user-new');
    const afterRetire = await rotation.getJwks();
    expect(afterRetire.keys.map((key) => key.kid)).toEqual([kidOf(newToken)]);
  });
});
