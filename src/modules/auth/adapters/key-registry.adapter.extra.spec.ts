import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { KeyRegistryAdapter } from './key-registry.adapter.js';

describe('KeyRegistryAdapter (extra coverage)', () => {
  it('rejects a non-RSA private key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-keys-'));
    const { privateKey, publicKey } = generateKeyPairSync('ec', {
      namedCurve: 'P-256',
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

    expect(() => registry.getSigningKey()).toThrow();
    rmSync(dir, { recursive: true, force: true });
  });

  it('supports string constructor arguments', () => {
    const dir = mkdtempSync(join(tmpdir(), 'string-keys-'));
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

    const registry = new KeyRegistryAdapter(
      privatePath,
      publicPath,
      'custom-kid',
    );

    expect(registry.getSigningKey().asymmetricKeyType).toBe('rsa');
    expect(registry.getCurrentKid()).toBe('custom-kid');
    rmSync(dir, { recursive: true, force: true });
  });

  it('rejects a non-RSA public key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-public-keys-'));
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const { publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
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

    expect(() => registry.getPublicKey()).toThrow();
    rmSync(dir, { recursive: true, force: true });
  });
});
