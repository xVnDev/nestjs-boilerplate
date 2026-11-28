import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { UnauthorizedDomainError } from '../../shared/domain/domain-error.js';
import { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';
import { RotateRefreshTokenUseCase } from './rotate-refresh-token.use-case.js';

describe('RotateRefreshTokenUseCase', () => {
  function makeMocks(useDefaultHasher = false) {
    const faker = createSeededFaker(21);
    const presented = 'presented-refresh-token';
    const hashFn = useDefaultHasher
      ? (token: string) => createHash('sha256').update(token).digest('hex')
      : vi.fn((token: string) => `hash:${token}`);

    const family = new RefreshTokenFamily({
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      hash: hashFn(presented),
      accountId: faker.string.uuid(),
      deviceId: 'device-1',
      sessionId: 'session-1',
    });

    const familyRepository = {
      findByHash: vi.fn().mockResolvedValue(family),
      save: vi.fn().mockImplementation(async (f) => f),
    } as any;

    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({
        sub: 'sub-1',
        userId: family.userId,
        email: 'user@example.com',
        roles: [],
      }),
      issueAccessToken: vi.fn().mockResolvedValue('new-access-token'),
      issueRefreshToken: vi.fn().mockResolvedValue('new-refresh-token'),
    } as any;

    const useCase = new RotateRefreshTokenUseCase(
      familyRepository,
      tokenIssuer,
      useDefaultHasher ? undefined : hashFn,
    );

    return {
      faker,
      presented,
      hashFn,
      family,
      familyRepository,
      tokenIssuer,
      useCase,
    };
  }

  it('rotates a current token into a new pair and persists one save', async () => {
    const { presented, familyRepository, tokenIssuer, useCase } = makeMocks();

    const result = await useCase.execute(presented);

    expect(result.tokens.accessToken).toBe('new-access-token');
    expect(result.tokens.refreshToken).toBe('new-refresh-token');
    expect(result.family).toBeInstanceOf(RefreshTokenFamily);
    expect(tokenIssuer.issueAccessToken).toHaveBeenCalledOnce();
    expect(tokenIssuer.issueRefreshToken).toHaveBeenCalledOnce();
    expect(familyRepository.save).toHaveBeenCalledOnce();
  });

  it('detects reuse, revokes the family, and issues no new tokens', async () => {
    const {
      presented,
      hashFn,
      family,
      familyRepository,
      tokenIssuer,
      useCase,
    } = makeMocks();

    family.rotate(hashFn('newer-refresh-token'));
    familyRepository.findByHash.mockResolvedValue(family);

    await expect(useCase.execute(presented)).rejects.toBeInstanceOf(
      UnauthorizedDomainError,
    );

    expect(family.status).toBe('revoked');
    expect(tokenIssuer.issueAccessToken).not.toHaveBeenCalled();
    expect(tokenIssuer.issueRefreshToken).not.toHaveBeenCalled();
    expect(familyRepository.save).toHaveBeenCalled();
  });

  it('throws when no family matches the presented token', async () => {
    const { presented, familyRepository, tokenIssuer, useCase } = makeMocks();
    familyRepository.findByHash.mockResolvedValue(null);

    await expect(useCase.execute(presented)).rejects.toBeInstanceOf(
      UnauthorizedDomainError,
    );

    expect(tokenIssuer.issueAccessToken).not.toHaveBeenCalled();
    expect(familyRepository.save).not.toHaveBeenCalled();
  });

  it('accepts an object input', async () => {
    const { presented, useCase } = makeMocks();
    const result = await useCase.execute({ refreshToken: presented });
    expect(result.tokens.accessToken).toBe('new-access-token');
  });

  it('uses the default hasher when none is provided', async () => {
    const { presented, useCase } = makeMocks(true);
    const result = await useCase.execute(presented);
    expect(result.tokens.accessToken).toBe('new-access-token');
  });

  it('throws when object input has no refresh token', async () => {
    const { useCase } = makeMocks();
    await expect(useCase.execute({} as any)).rejects.toBeInstanceOf(
      UnauthorizedDomainError,
    );
  });

  it('throws when token verification fails', async () => {
    const { presented, tokenIssuer, useCase } = makeMocks();
    tokenIssuer.verify.mockRejectedValue(new Error('bad'));
    await expect(useCase.execute(presented)).rejects.toBeInstanceOf(
      UnauthorizedDomainError,
    );
    expect(tokenIssuer.issueAccessToken).not.toHaveBeenCalled();
  });

  it('accepts token field', async () => {
    const { presented, useCase } = makeMocks();
    const result = await useCase.execute({ token: presented } as any);
    expect(result.tokens.accessToken).toBe('new-access-token');
  });

  it('accepts refresh_token field', async () => {
    const { presented, useCase } = makeMocks();
    const result = await useCase.execute({ refresh_token: presented } as any);
    expect(result.tokens.accessToken).toBe('new-access-token');
  });

  it('computes expiresIn from a jwt with exp and iat', async () => {
    const { presented, tokenIssuer, useCase } = makeMocks();
    const accessToken =
      Buffer.from(JSON.stringify({ kid: 'kid-1', alg: 'RS256' })).toString(
        'base64url',
      ) +
      '.' +
      Buffer.from(JSON.stringify({ exp: 1000, iat: 100 })).toString(
        'base64url',
      ) +
      '.sig';
    tokenIssuer.issueAccessToken.mockResolvedValue(accessToken);
    const result = await useCase.execute(presented);
    expect(result.tokens.accessToken).toBe(accessToken);
    expect(result.tokens.expiresIn).toBe(900);
  });

  it('computes expiresIn from a jwt with exp only', async () => {
    const { presented, tokenIssuer, useCase } = makeMocks();
    const accessToken =
      Buffer.from(JSON.stringify({ kid: 'kid-1', alg: 'RS256' })).toString(
        'base64url',
      ) +
      '.' +
      Buffer.from(JSON.stringify({ exp: 1000 })).toString('base64url') +
      '.sig';
    tokenIssuer.issueAccessToken.mockResolvedValue(accessToken);
    const result = await useCase.execute(presented);
    expect(result.tokens.expiresIn).toBeGreaterThanOrEqual(0);
  });

  it('computes expiresIn from a memory token with exp and iat', async () => {
    const { presented, tokenIssuer, useCase } = makeMocks();
    const accessToken = Buffer.from(
      JSON.stringify({ exp: 1000, iat: 100 }),
    ).toString('base64url');
    tokenIssuer.issueAccessToken.mockResolvedValue(accessToken);
    const result = await useCase.execute(presented);
    expect(result.tokens.expiresIn).toBe(Math.floor((1000 - 100) / 1000));
  });

  it('returns zero expiresIn when no exp is present', async () => {
    const { presented, tokenIssuer, useCase } = makeMocks();
    const accessToken =
      Buffer.from(JSON.stringify({ kid: 'kid-1', alg: 'RS256' })).toString(
        'base64url',
      ) +
      '.' +
      Buffer.from(JSON.stringify({ foo: 'bar' })).toString('base64url') +
      '.sig';
    tokenIssuer.issueAccessToken.mockResolvedValue(accessToken);
    const result = await useCase.execute(presented);
    expect(result.tokens.expiresIn).toBe(0);
  });
});
