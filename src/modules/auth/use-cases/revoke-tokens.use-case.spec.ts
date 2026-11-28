import { describe, expect, it, vi } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { RevocationCommand } from '../domain/value-objects/revocation-command.vo.js';
import { RevokeTokensUseCase } from './revoke-tokens.use-case.js';

describe('RevokeTokensUseCase', () => {
  function makeMocks() {
    const faker = createSeededFaker(41);
    const expiresAt = new Date(Date.now() + 60_000);
    const family = {
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      accountId: faker.string.uuid(),
      deviceId: 'device-1',
      sessionId: 'session-1',
      expiresAt,
      revokeFamily: vi.fn(),
    } as any;

    const familyRepository = {
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
      revokeBySession: vi.fn().mockResolvedValue([family]),
    } as any;

    const blacklist = {
      add: vi.fn().mockResolvedValue(undefined),
      has: vi.fn().mockResolvedValue(false),
      delete: vi.fn().mockResolvedValue(undefined),
    } as any;

    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({ jti: 'access-jti', exp: 999999 }),
    } as any;

    const useCase = new RevokeTokensUseCase(
      familyRepository,
      blacklist,
      tokenIssuer,
    );

    return { faker, family, familyRepository, blacklist, tokenIssuer, useCase, expiresAt };
  }

  it('session scope revokes one family and adds one blacklist entry', async () => {
    const { family, familyRepository, blacklist, useCase, expiresAt } =
      makeMocks();
    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });

    const result = await useCase.execute(command);

    expect(familyRepository.revokeBySession).toHaveBeenCalledWith('session-1');
    expect(family.revokeFamily).toHaveBeenCalled();
    expect(blacklist.add).toHaveBeenCalledOnce();
    expect(blacklist.add).toHaveBeenCalledWith(family.id, expiresAt);
    expect(result).toHaveLength(1);
  });

  it('device scope revokes only matching-device families', async () => {
    const { familyRepository, blacklist, useCase } = makeMocks();
    const command = new RevocationCommand({
      scope: 'device',
      deviceId: 'device-1',
    });

    await useCase.execute(command);

    expect(familyRepository.revokeByDevice).toHaveBeenCalledWith('device-1');
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('account scope revokes broadly', async () => {
    const { family, familyRepository, useCase } = makeMocks();
    const command = new RevocationCommand({
      scope: 'account',
      accountId: family.accountId,
    });

    await useCase.execute(command);

    expect(familyRepository.revokeByAccount).toHaveBeenCalledWith(
      family.accountId,
    );
  });

  it('user scope revokes broadly', async () => {
    const { family, familyRepository, useCase } = makeMocks();
    const command = new RevocationCommand({
      scope: 'user',
      userId: family.userId,
    });

    await useCase.execute(command);

    expect(familyRepository.revokeByUser).toHaveBeenCalledWith(family.userId);
  });

  it('passes expiresAt to blacklist add', async () => {
    const { blacklist, useCase, expiresAt } = makeMocks();
    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });

    await useCase.execute(command);

    const call = blacklist.add.mock.calls[0];
    expect(call[1]).toBe(expiresAt);
  });
});
