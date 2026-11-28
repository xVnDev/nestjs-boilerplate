import { describe, expect, it, vi } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { UnauthorizedDomainError } from '../../shared/domain/domain-error.js';
import { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';
import { RotateRefreshTokenUseCase } from './rotate-refresh-token.use-case.js';

describe('RotateRefreshTokenUseCase', () => {
  function makeMocks() {
    const faker = createSeededFaker(21);
    const presented = 'presented-refresh-token';
    const hashFn = vi.fn((token: string) => `hash:${token}`);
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
      hashFn,
    );

    return { faker, presented, hashFn, family, familyRepository, tokenIssuer, useCase };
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
    const { presented, hashFn, family, familyRepository, tokenIssuer, useCase } =
      makeMocks();

    // Make the presented token an older generation.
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
});
