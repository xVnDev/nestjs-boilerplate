/**
 * @file Unit tests for the JWT strategy.
 */

import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { JwtStrategy } from './jwt.strategy.js';
import { KeyRegistryAdapter } from '../adapters/key-registry.adapter.js';

describe('JwtStrategy', () => {
  function makeRegistry() {
    const dir = mkdtempSync(join(tmpdir(), 'jwt-strategy-keys-'));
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
      dir,
    };
  }

  it('returns the principal for a valid token', async () => {
    const payload = {
      sub: 'sub-1',
      userId: 'user-1',
      email: 'user@example.com',
    };
    const tokenIssuer = { verify: vi.fn().mockResolvedValue(payload) };
    const strategy = new JwtStrategy(tokenIssuer as any);

    const principal = await strategy.validate('token-1');

    expect(tokenIssuer.verify).toHaveBeenCalledWith('token-1');
    expect(principal).toMatchObject({
      userId: 'user-1',
      email: 'user@example.com',
    });
  });

  it('throws for an invalid token', async () => {
    const tokenIssuer = { verify: vi.fn().mockRejectedValue(new Error('bad')) };
    const strategy = new JwtStrategy(tokenIssuer as any);

    await expect(strategy.validate('bad-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('returns a principal from a decoded payload without a token', async () => {
    const tokenIssuer = { verify: vi.fn() };
    const strategy = new JwtStrategy(tokenIssuer as any);

    const principal = await strategy.validate({
      userId: 'user-2',
      sub: 'sub-2',
      email: 'user2@example.com',
    });

    expect(principal).toMatchObject({
      userId: 'user-2',
      email: 'user2@example.com',
    });
  });

  it('extracts a token from an object argument', async () => {
    const payload = { sub: 'sub-3', userId: 'user-3', email: 'u3@example.com' };
    const tokenIssuer = { verify: vi.fn().mockResolvedValue(payload) };
    const strategy = new JwtStrategy(tokenIssuer as any);

    const principal = await strategy.validate({ token: 'token-obj' });

    expect(tokenIssuer.verify).toHaveBeenCalledWith('token-obj');
    expect(principal).toMatchObject({ userId: 'user-3' });
  });

  it('extracts an access token from an object argument', async () => {
    const payload = { sub: 'sub-4', userId: 'user-4', email: 'u4@example.com' };
    const tokenIssuer = { verify: vi.fn().mockResolvedValue(payload) };
    const strategy = new JwtStrategy(tokenIssuer as any);

    const principal = await strategy.validate({ accessToken: 'access-obj' });

    expect(tokenIssuer.verify).toHaveBeenCalledWith('access-obj');
    expect(principal).toMatchObject({ userId: 'user-4' });
  });

  it('throws when no token or payload is provided', async () => {
    const tokenIssuer = { verify: vi.fn() };
    const strategy = new JwtStrategy(tokenIssuer as any);

    await expect(strategy.validate(123)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('resolves a signing key through the secret provider', () => {
    const { registry, dir } = makeRegistry();
    const tokenIssuer = { verify: vi.fn() };
    const strategy = new JwtStrategy(tokenIssuer as any, registry);
    const done = vi.fn();

    (strategy as any)._secretOrKeyProvider({}, 'token', done);

    expect(done).toHaveBeenCalled();
    rmSync(dir, { recursive: true, force: true });
  });

  it('reports a secret provider error for an invalid registry', () => {
    const dir = mkdtempSync(join(tmpdir(), 'bad-strategy-keys-'));
    const registry = new KeyRegistryAdapter({
      privateKeyPath: join(dir, 'missing-private.pem'),
      publicKeyPath: join(dir, 'missing-public.pem'),
    });
    const tokenIssuer = { verify: vi.fn() };
    const strategy = new JwtStrategy(tokenIssuer as any, registry);
    const done = vi.fn();

    (strategy as any)._secretOrKeyProvider({}, 'token', done);

    expect(done).toHaveBeenCalled();
    expect(done.mock.calls[0][0] as Error | null).not.toBeNull();
    rmSync(dir, { recursive: true, force: true });
  });

  it('falls back to a placeholder when no registry is provided', () => {
    const tokenIssuer = { verify: vi.fn() };
    const strategy = new JwtStrategy(tokenIssuer as any);
    const done = vi.fn();

    (strategy as any)._secretOrKeyProvider({}, 'token', done);

    expect(done).toHaveBeenCalledWith(null, 'nestjs-ddd-jwt');
  });
});
