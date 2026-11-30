/**
 * @file Unit tests for the login use case MFA challenge path.
 */

import { describe, expect, it, vi } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { LoginUseCase } from './login.use-case.js';

describe('LoginUseCase MFA challenge', () => {
  function makeIssuer() {
    return {
      issueAccessToken: vi.fn().mockResolvedValue('access-token'),
      issueRefreshToken: vi.fn().mockResolvedValue('refresh-token'),
      verify: vi.fn(),
    } as any;
  }

  it('issues mfaChallenge when TOTP enrolled', async () => {
    const faker = createSeededFaker(7);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
    };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const totpStore = {
      findByUser: vi.fn().mockResolvedValue({ enabled: true, secret: 'S' }),
      save: vi.fn(),
      delete: vi.fn(),
    } as any;
    const mfaChallenge = {
      issue: vi.fn().mockReturnValue('challenge-1'),
      consume: vi.fn(),
    } as any;

    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      undefined,
      totpStore,
      mfaChallenge,
    );
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });

    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('mfaChallenge');
    expect(result.challengeToken ?? result.challenge ?? result.mfaToken).toBe(
      'challenge-1',
    );
    expect(issuer.issueAccessToken).not.toHaveBeenCalled();
  });

  it('issues tokens when TOTP not enrolled', async () => {
    const faker = createSeededFaker(8);
    const email = faker.internet.email().toLowerCase();
    const user = {
      id: faker.string.uuid(),
      email,
      passwordHash: 'hash',
      emailVerified: true,
      sub: { toString: () => 'local:id' },
      roles: ['user'],
    };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const hasher = {
      hash: vi.fn(),
      verify: vi.fn().mockResolvedValue(true),
    } as any;
    const issuer = makeIssuer();
    const queue = { enqueue: vi.fn(), produce: vi.fn() } as any;
    const totpStore = {
      findByUser: vi.fn().mockResolvedValue({ enabled: false, secret: 'S' }),
      save: vi.fn(),
      delete: vi.fn(),
    } as any;
    const mfaChallenge = { issue: vi.fn(), consume: vi.fn() } as any;

    const useCase = new LoginUseCase(
      users,
      hasher,
      issuer,
      queue,
      undefined,
      undefined,
      totpStore,
      mfaChallenge,
    );
    const result: any = await useCase.execute({
      email,
      password: 'password123',
    });

    const kind = result?.kind ?? result?.status ?? result?.type;
    expect(kind).toBe('tokens');
    expect(mfaChallenge.issue).not.toHaveBeenCalled();
  });
});
