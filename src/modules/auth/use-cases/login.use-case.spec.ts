/**
 * @file Unit tests for the login use case.
 */

import { describe, expect, it, vi } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { UnauthorizedDomainError } from '../../shared/domain/domain-error.js';
import { LoginUseCase } from './login.use-case.js';

describe('LoginUseCase', () => {
  function makeTokenIssuer(accessToken: string) {
    return {
      issueAccessToken: vi.fn().mockResolvedValue(accessToken),
      issueRefreshToken: vi.fn().mockResolvedValue('refresh-token'),
      verify: vi.fn(),
    } as any;
  }

  it('returns an AuthResult with tokens for an active user', async () => {
    const faker = createSeededFaker(10);
    const principal = {
      userId: faker.string.uuid(),
      sub: { toString: () => 'local:id' },
      email: faker.internet.email(),
    } as any;

    const jwtLikeToken =
      Buffer.from(JSON.stringify({ kid: 'kid-1', alg: 'RS256' })).toString(
        'base64url',
      ) +
      '.' +
      Buffer.from(JSON.stringify({ exp: 1000, iat: 100 })).toString(
        'base64url',
      ) +
      '.sig';

    const users = {
      findById: vi
        .fn()
        .mockResolvedValue({ id: principal.userId, isActive: true }),
    } as any;
    const tokenIssuer = makeTokenIssuer(jwtLikeToken);
    const useCase = new LoginUseCase(users, tokenIssuer);
    const result = await useCase.execute(principal);

    expect(result.principal).toBe(principal);
    expect(typeof result.session).toBe('string');
    expect(result.tokens?.accessToken).toBe(jwtLikeToken);
    expect(result.tokens?.refreshToken).toBe('refresh-token');
    expect(tokenIssuer.issueAccessToken).toHaveBeenCalled();
    expect(tokenIssuer.issueRefreshToken).toHaveBeenCalled();
  });

  it('handles a memory-style token', async () => {
    const faker = createSeededFaker(13);
    const principal = {
      userId: faker.string.uuid(),
      sub: { toString: () => 'local:id' },
      email: faker.internet.email(),
    } as any;

    const users = {
      findById: vi
        .fn()
        .mockResolvedValue({ id: principal.userId, isActive: true }),
    } as any;
    const tokenIssuer = makeTokenIssuer('memory-token');
    const useCase = new LoginUseCase(users, tokenIssuer);
    const result = await useCase.execute(principal);

    expect(result.tokens?.accessToken).toBe('memory-token');
    expect(result.kid).toBe('');
  });

  it('covers jwt token with exp only', async () => {
    const faker = createSeededFaker(14);
    const principal = {
      userId: faker.string.uuid(),
      sub: { toString: () => 'local:id' },
      email: faker.internet.email(),
    } as any;

    const token =
      Buffer.from(JSON.stringify({ kid: 'kid-1', alg: 'RS256' })).toString(
        'base64url',
      ) +
      '.' +
      Buffer.from(JSON.stringify({ exp: 1000 })).toString('base64url') +
      '.sig';

    const users = {
      findById: vi
        .fn()
        .mockResolvedValue({ id: principal.userId, isActive: true }),
    } as any;
    const useCase = new LoginUseCase(users, makeTokenIssuer(token));
    const result = await useCase.execute(principal);

    expect(result.tokens?.accessToken).toBe(token);
  });

  it('covers memory token with exp and iat', async () => {
    const faker = createSeededFaker(15);
    const principal = {
      userId: faker.string.uuid(),
      sub: { toString: () => 'local:id' },
      email: faker.internet.email(),
    } as any;

    const iat = 100;
    const exp = 1000;
    const token = Buffer.from(
      JSON.stringify({ kid: 'kid-1', payload: {}, exp, iat }),
    ).toString('base64url');

    const users = {
      findById: vi
        .fn()
        .mockResolvedValue({ id: principal.userId, isActive: true }),
    } as any;
    const useCase = new LoginUseCase(users, makeTokenIssuer(token));
    const result = await useCase.execute(principal);

    expect(result.tokens?.accessToken).toBe(token);
  });

  it('covers final zero expiry', async () => {
    const faker = createSeededFaker(16);
    const principal = {
      userId: faker.string.uuid(),
      sub: { toString: () => 'local:id' },
      email: faker.internet.email(),
    } as any;

    const token =
      Buffer.from(JSON.stringify({ kid: 'kid-1', alg: 'RS256' })).toString(
        'base64url',
      ) +
      '.' +
      Buffer.from(JSON.stringify({ foo: 'bar' })).toString('base64url') +
      '.sig';

    const users = {
      findById: vi
        .fn()
        .mockResolvedValue({ id: principal.userId, isActive: true }),
    } as any;
    const useCase = new LoginUseCase(users, makeTokenIssuer(token));
    const result = await useCase.execute(principal);

    expect(result.tokens?.accessToken).toBe(token);
  });

  it('throws a domain error for an inactive user', async () => {
    const faker = createSeededFaker(11);
    const principal = {
      userId: faker.string.uuid(),
      sub: { toString: () => 'local:id' },
      email: faker.internet.email(),
    } as any;

    const users = {
      findById: vi
        .fn()
        .mockResolvedValue({ id: principal.userId, isActive: false }),
    } as any;
    const useCase = new LoginUseCase(users, makeTokenIssuer('access-token'));

    await expect(useCase.execute(principal)).rejects.toBeInstanceOf(
      UnauthorizedDomainError,
    );
  });

  it('throws when the user cannot be found', async () => {
    const faker = createSeededFaker(12);
    const principal = {
      userId: faker.string.uuid(),
      sub: { toString: () => 'local:id' },
      email: faker.internet.email(),
    } as any;

    const users = { findById: vi.fn().mockResolvedValue(null) } as any;
    const useCase = new LoginUseCase(users, makeTokenIssuer('access-token'));

    await expect(useCase.execute(principal)).rejects.toBeInstanceOf(
      UnauthorizedDomainError,
    );
  });
});
