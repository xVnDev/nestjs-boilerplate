/**
 * @file Unit tests for the secret rotation service and its JWT integration.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as jwt from 'jsonwebtoken';
import {
  SecretRotationService,
  SECRET_ROTATION_GRACE_DEFAULT,
  type SecretRotationOptions,
} from './secret-rotation.service.js';
import { VersionedSecret } from '../domain/value-objects/versioned-secret.vo.js';
import { VersionedSecretStoreMemoryAdapter } from '../adapters/versioned-secret-store.memory.adapter.js';
import { KeyRegistryAdapter } from '../../auth/adapters/key-registry.adapter.js';
import { JwtTokenIssuerAdapter } from '../../auth/adapters/jwt-token-issuer.adapter.js';
import type { VersionedSecretStore } from '../domain/ports/versioned-secret-store.port.js';
import type { AuditEmission, AuditEmitterLike } from './audit.emitter.js';

const current = generateKeyPairSync('rsa', { modulusLength: 2048 });
const next = generateKeyPairSync('rsa', { modulusLength: 2048 });
const currentPem = current.privateKey.export({
  type: 'pkcs8',
  format: 'pem',
}) as string;
const nextPem = next.privateKey.export({
  type: 'pkcs8',
  format: 'pem',
}) as string;

function makeStore() {
  return {
    getActive: vi.fn<(purpose?: string) => Promise<VersionedSecret | null>>(
      async () => null,
    ),
    get: vi.fn<
      (version: number, purpose?: string) => Promise<VersionedSecret | null>
    >(async () => null),
    rotate: vi.fn<
      (value: string, purpose?: string) => Promise<VersionedSecret>
    >(async (value: string) =>
      VersionedSecret.create({ version: 1, value, isActive: true }),
    ),
    retire: vi.fn<(version: number, purpose?: string) => Promise<void>>(
      async () => undefined,
    ),
  } satisfies VersionedSecretStore;
}

function makeService(
  store: VersionedSecretStore,
  options?: SecretRotationOptions,
  audit?: AuditEmitterLike,
): SecretRotationService {
  return new SecretRotationService(store, options, audit);
}

function activeSecret(version = 1, value = currentPem): VersionedSecret {
  return VersionedSecret.create({
    version,
    value,
    createdAt: new Date(),
    isActive: true,
  });
}

describe('SecretRotationService', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns null and an empty JWKS before the first rotation', async () => {
    const service = makeService(makeStore());

    expect(await service.getSigningKey()).toBeNull();
    expect(await service.getEncryptionKey()).toBeNull();
    expect(await service.getJwks()).toEqual({ keys: [] });
    expect(await service.getVerificationKey('v1-0123456789abcdef')).toBeNull();
  });

  it('derives a stable versioned kid from the active signing key', async () => {
    const store = makeStore();
    store.getActive.mockResolvedValue(activeSecret(2));

    const first = await makeService(store).getSigningKey();
    const second = await makeService(store).getSigningKey();

    expect(first?.version).toBe(2);
    expect(first?.kid).toMatch(/^v2-[0-9a-f]{16}$/);
    expect(first?.kid).toBe(second?.kid);
    expect(first?.privateKey.asymmetricKeyType).toBe('rsa');
    expect(first?.publicKey.asymmetricKeyType).toBe('rsa');
  });

  it('returns the active encryption key value', async () => {
    const store = makeStore();
    store.getActive.mockResolvedValue(
      VersionedSecret.create({
        version: 4,
        value: 'encryption-value',
        isActive: true,
      }),
    );

    expect(await makeService(store).getEncryptionKey()).toEqual({
      version: 4,
      key: 'encryption-value',
    });
  });

  it('resolves the active key and rejects malformed or stale kids', async () => {
    const active = activeSecret();
    const store = makeStore();
    store.getActive.mockResolvedValue(active);
    store.get.mockResolvedValue(active);
    const service = makeService(store);
    const signing = await service.getSigningKey();

    expect(
      (await service.getVerificationKey(signing!.kid))?.export({
        type: 'spki',
        format: 'pem',
      }),
    ).toBe(signing?.publicKey.export({ type: 'spki', format: 'pem' }));
    expect(await service.getVerificationKey('not-a-kid')).toBeNull();
    expect(await service.getVerificationKey('v1-0000000000000000')).toBeNull();

    store.get.mockResolvedValue(null);
    expect(await service.getVerificationKey(signing!.kid)).toBeNull();
  });

  it('keeps the previous key verifiable during grace and rejects it after', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    const active = VersionedSecret.create({
      version: 2,
      value: nextPem,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      isActive: true,
    });
    const previous = VersionedSecret.create({
      version: 1,
      value: currentPem,
      createdAt: new Date('2025-12-31T00:00:00.000Z'),
      isActive: false,
    });
    const store = makeStore();
    store.getActive.mockResolvedValue(active);
    store.get.mockImplementation(async (version: number) =>
      version === 1 ? previous : active,
    );
    const service = makeService(store, { graceMs: 60_000 });

    const inGrace = await service.getJwks();
    expect(inGrace.keys.map((key) => key.kid)).toHaveLength(2);
    const previousKid = inGrace.keys[0].kid;
    expect(previousKid).toMatch(/^v1-/);
    expect(await service.getVerificationKey(previousKid)).not.toBeNull();

    vi.setSystemTime(new Date('2026-01-01T00:01:00.000Z'));
    expect(await service.getVerificationKey(previousKid)).toBeNull();
    const afterGrace = await service.getJwks();
    expect(afterGrace.keys).toHaveLength(1);
    expect(afterGrace.keys[0].kid).toMatch(/^v2-/);
  });

  it('skips missing versions when publishing the JWKS', async () => {
    const active = activeSecret(3);
    const store = makeStore();
    store.getActive.mockResolvedValue(active);
    store.get.mockResolvedValue(null);

    expect(await makeService(store).getJwks()).toEqual({ keys: [] });
  });

  it('publishes and retires versions by purpose', async () => {
    const store = makeStore();
    const rotated = VersionedSecret.create({
      version: 3,
      value: 'rotated',
      isActive: true,
    });
    store.rotate.mockResolvedValue(rotated);
    const emit = vi.fn<(input: AuditEmission) => Promise<void>>(
      async () => undefined,
    );
    const service = makeService(store, undefined, { emit });

    expect(await service.rotateSigning(currentPem)).toBe(rotated);
    expect(store.rotate).toHaveBeenCalledWith(currentPem, 'signing');

    await service.rotateEncryption('encryption-value');
    expect(store.rotate).toHaveBeenLastCalledWith(
      'encryption-value',
      'encryption',
    );

    await service.rotate('custom', 'custom-value');
    expect(store.rotate).toHaveBeenLastCalledWith('custom-value', 'custom');

    await service.retire(1);
    expect(store.retire).toHaveBeenCalledWith(1, 'signing');

    await service.retire(2, 'encryption');
    expect(store.retire).toHaveBeenLastCalledWith(2, 'encryption');

    expect(emit).toHaveBeenCalledWith({
      actorId: 'system:secrets-rotation',
      action: 'secrets.rotate',
      target: 'signing',
      outcome: 'success',
      metadata: { version: 3 },
    });
    expect(emit).toHaveBeenCalledWith({
      actorId: 'system:secrets-rotation',
      action: 'secrets.retire',
      target: 'encryption',
      outcome: 'success',
      metadata: { version: 2 },
    });

    const auditPayload = JSON.stringify(emit.mock.calls);
    expect(auditPayload).not.toContain('rotated');
    expect(auditPayload).not.toContain('encryption-value');
    expect(auditPayload).not.toContain('custom-value');
    expect(auditPayload).not.toContain('PRIVATE KEY');
    for (const [input] of emit.mock.calls) {
      expect(Object.keys(input.metadata ?? {})).toEqual(['version']);
    }
  });

  it('does not emit a success audit event when rotation fails', async () => {
    const store = makeStore();
    store.rotate.mockRejectedValue(new Error('store unavailable'));
    const emit = vi.fn<(input: AuditEmission) => Promise<void>>(
      async () => undefined,
    );

    await expect(
      makeService(store, undefined, { emit }).rotateSigning(currentPem),
    ).rejects.toThrow('store unavailable');

    expect(emit).not.toHaveBeenCalled();
  });

  it('uses the default grace window when none is configured', () => {
    const service = makeService(makeStore());
    const now = Date.now();
    expect(service.isWithinGrace(new Date(now - 1_000))).toBe(true);
    expect(
      service.isWithinGrace(new Date(now - SECRET_ROTATION_GRACE_DEFAULT - 1)),
    ).toBe(false);
  });

  it('rejects invalid and non-RSA signing material', async () => {
    const invalid = makeStore();
    invalid.getActive.mockResolvedValue(activeSecret(1, 'not-a-private-key'));

    await expect(makeService(invalid).getSigningKey()).rejects.toThrow();

    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const nonRsa = makeStore();
    nonRsa.getActive.mockResolvedValue(
      activeSecret(
        1,
        ec.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
      ),
    );

    await expect(makeService(nonRsa).getSigningKey()).rejects.toThrow(
      'Invalid RSA signing key',
    );
  });
});

describe('JwtTokenIssuerAdapter with secret rotation', () => {
  function makeRegistry() {
    const dir = mkdtempSync(join(tmpdir(), 'rotation-keys-'));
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
    return {
      registry: new KeyRegistryAdapter({
        privateKeyPath: privatePath,
        publicKeyPath: publicPath,
      }),
      privateKey,
      dir,
    };
  }

  it('falls back to the file registry when no signing version exists', async () => {
    const { registry, dir } = makeRegistry();
    const rotation = makeService(new VersionedSecretStoreMemoryAdapter());
    const adapter = new JwtTokenIssuerAdapter(
      registry,
      { issuer: 'iss', audience: 'aud' },
      rotation,
    );

    const token = await adapter.issueAccessToken({ sub: 's', userId: 'u' });
    const header = JSON.parse(
      Buffer.from(token.split('.')[0], 'base64url').toString(),
    );
    expect(header.kid).toBe(registry.getCurrentKid());
    expect((await adapter.verify(token)).userId).toBe('u');

    rmSync(dir, { recursive: true, force: true });
  });

  it('signs with the active version and keeps the previous kid valid until retired', async () => {
    const { registry, dir, privateKey } = makeRegistry();
    const store = new VersionedSecretStoreMemoryAdapter();
    const rotation = makeService(store, { graceMs: 60_000 });
    const adapter = new JwtTokenIssuerAdapter(
      registry,
      { issuer: 'iss', audience: 'aud' },
      rotation,
    );

    await rotation.rotateSigning(currentPem);
    const firstToken = await adapter.issueAccessToken({
      sub: 's1',
      userId: 'u1',
    });
    const firstKid = rotationKid(firstToken);
    expect(firstKid).toMatch(/^v1-/);

    await rotation.rotateSigning(nextPem);
    const secondToken = await adapter.issueAccessToken({
      sub: 's2',
      userId: 'u2',
    });
    const secondKid = rotationKid(secondToken);
    expect(secondKid).toMatch(/^v2-/);
    expect(secondKid).not.toBe(firstKid);

    expect((await adapter.verify(firstToken)).userId).toBe('u1');
    expect((await adapter.verify(secondToken)).userId).toBe('u2');

    const jwks = await rotation.getJwks();
    expect(jwks.keys.map((key) => key.kid)).toEqual([firstKid, secondKid]);

    const forged = jwt.sign({ sub: 's', userId: 'u' }, privateKey, {
      algorithm: 'RS256',
      keyid: 'v1-0000000000000000',
      issuer: 'iss',
      audience: 'aud',
    });
    await expect(adapter.verify(forged)).rejects.toThrow();

    await rotation.retire(1);
    await expect(adapter.verify(firstToken)).rejects.toThrow();
    expect((await adapter.verify(secondToken)).userId).toBe('u2');

    rmSync(dir, { recursive: true, force: true });
  });
});

function rotationKid(token: string): string {
  const header = JSON.parse(
    Buffer.from(token.split('.')[0], 'base64url').toString(),
  );
  return header.kid;
}
