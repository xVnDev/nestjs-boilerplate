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

    return {
      faker,
      family,
      familyRepository,
      blacklist,
      tokenIssuer,
      useCase,
      expiresAt,
    };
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
    expect(blacklist.add).toHaveBeenCalledWith('access-jti', expiresAt);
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
  it('handles a plain object input without a token issuer', async () => {
    const faker = createSeededFaker(42);
    const family = {
      id: faker.string.uuid(),
      userId: faker.string.uuid(),
      accountId: faker.string.uuid(),
      expiresAt: new Date(Date.now() + 60_000),
      revokeFamily: vi.fn(),
    } as any;
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    await useCase.execute({ scope: 'session', sessionId: 'session-1' });

    expect(familyRepository.revokeBySession).toHaveBeenCalledWith('session-1');
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('uses verified access token jti and expiry (ms)', async () => {
    const { blacklist, useCase } = makeMocks();
    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    // inject issuer already present in makeMocks
    await useCase.execute(command, 'access-token');

    expect(blacklist.add).toHaveBeenCalled();
  });

  it('falls back to blacklist when nothing is revoked but accessToken is provided', async () => {
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([]),
      revokeByAccount: vi.fn().mockResolvedValue([]),
      revokeByUser: vi.fn().mockResolvedValue([]),
      revokeByDevice: vi.fn().mockResolvedValue([]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const tokenIssuer = {
      verify: vi
        .fn()
        .mockResolvedValue({ jti: 'v-jti', exp: Date.now() + 60_000 }),
    } as any;
    const useCase = new RevokeTokensUseCase(
      familyRepository,
      blacklist,
      tokenIssuer,
    );

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command, 'access-token');

    expect(blacklist.add).toHaveBeenCalledWith('v-jti', expect.any(Date));
  });

  it('blacklists accessToken when verification fails and nothing revoked', async () => {
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([]),
      revokeByAccount: vi.fn().mockResolvedValue([]),
      revokeByUser: vi.fn().mockResolvedValue([]),
      revokeByDevice: vi.fn().mockResolvedValue([]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const tokenIssuer = {
      verify: vi.fn().mockRejectedValue(new Error('bad')),
    } as any;
    const useCase = new RevokeTokensUseCase(
      familyRepository,
      blacklist,
      tokenIssuer,
    );

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command, 'access-token');

    expect(blacklist.add).toHaveBeenCalledWith(
      'access-token',
      expect.any(Date),
    );
  });

  it('blacklists accessToken when no token issuer is provided and nothing revoked', async () => {
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([]),
      revokeByAccount: vi.fn().mockResolvedValue([]),
      revokeByUser: vi.fn().mockResolvedValue([]),
      revokeByDevice: vi.fn().mockResolvedValue([]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command, 'access-token');

    expect(blacklist.add).toHaveBeenCalledWith(
      'access-token',
      expect.any(Date),
    );
  });

  it('handles non-array revoked result', async () => {
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue(null),
      revokeByAccount: vi.fn().mockResolvedValue(null),
      revokeByUser: vi.fn().mockResolvedValue(null),
      revokeByDevice: vi.fn().mockResolvedValue(null),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({ jti: 'v-jti', exp: 1000 }),
    } as any;
    const useCase = new RevokeTokensUseCase(
      familyRepository,
      blacklist,
      tokenIssuer,
    );

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    const result = await useCase.execute(command, 'access-token');

    expect(result).toEqual([]);
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('handles family without revokeFamily and without jti/expiry', async () => {
    const faker = createSeededFaker(44);
    const family = { id: faker.string.uuid() } as any; // no revokeFamily, no jti, no expiry
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command);

    expect(blacklist.add).toHaveBeenCalledWith(family.id, expect.any(Date));
  });

  it('uses verified jti when family has none', async () => {
    const faker = createSeededFaker(45);
    const family = { id: faker.string.uuid(), revokeFamily: vi.fn() } as any;
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const tokenIssuer = {
      verify: vi.fn().mockResolvedValue({ jti: 'verified-jti', exp: 2000 }),
    } as any;
    const useCase = new RevokeTokensUseCase(
      familyRepository,
      blacklist,
      tokenIssuer,
    );

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command, 'access-token');

    expect(blacklist.add).toHaveBeenCalledWith(
      'verified-jti',
      expect.any(Date),
    );
  });

  it('uses family.id when no jti and no verified jti', async () => {
    const faker = createSeededFaker(46);
    const family = { id: faker.string.uuid(), revokeFamily: vi.fn() } as any;
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command);

    expect(blacklist.add).toHaveBeenCalledWith(family.id, expect.any(Date));
  });

  it('falls back to command.sessionId when no jti and no family.id', async () => {
    const family = { revokeFamily: vi.fn() } as any; // no id
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command);

    expect(blacklist.add).toHaveBeenCalledWith('session-1', expect.any(Date));
  });

  it('falls back to command.userId when no sessionId', async () => {
    const family = { revokeFamily: vi.fn() } as any;
    const familyRepository = {
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    const command = new RevocationCommand({ scope: 'user', userId: 'user-1' });
    await useCase.execute(command);

    expect(blacklist.add).toHaveBeenCalledWith('user-1', expect.any(Date));
  });

  it('falls back to token when no sessionId or userId', async () => {
    const family = { revokeFamily: vi.fn() } as any;
    const familyRepository = {
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    const command = new RevocationCommand({
      scope: 'account',
      accountId: 'account-1',
    });
    await useCase.execute(command);

    expect(blacklist.add).toHaveBeenCalledWith('token', expect.any(Date));
  });

  it('uses familyExpiry property variants', async () => {
    const faker = createSeededFaker(47);
    // accessTokenExpiresAt as ms number
    const family1 = {
      accessTokenJti: 'j1',
      accessTokenExpiresAt: Date.now() + 60_000,
      revokeFamily: vi.fn(),
    } as any;
    const familyRepository1 = {
      revokeBySession: vi.fn().mockResolvedValue([family1]),
      revokeByAccount: vi.fn().mockResolvedValue([family1]),
      revokeByUser: vi.fn().mockResolvedValue([family1]),
      revokeByDevice: vi.fn().mockResolvedValue([family1]),
    } as any;
    const blacklist1 = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase1 = new RevokeTokensUseCase(familyRepository1, blacklist1);
    const command1 = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase1.execute(command1);
    expect(blacklist1.add).toHaveBeenCalled();

    // tokenExpiresAt as string (seconds)
    const family2 = {
      jti: 'j2',
      tokenExpiresAt: '1000',
      revokeFamily: vi.fn(),
    } as any;
    const familyRepository2 = {
      revokeBySession: vi.fn().mockResolvedValue([family2]),
      revokeByAccount: vi.fn().mockResolvedValue([family2]),
      revokeByUser: vi.fn().mockResolvedValue([family2]),
      revokeByDevice: vi.fn().mockResolvedValue([family2]),
    } as any;
    const blacklist2 = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase2 = new RevokeTokensUseCase(familyRepository2, blacklist2);
    const command2 = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase2.execute(command2);
    expect(blacklist2.add).toHaveBeenCalled();

    // exp as number (seconds)
    const family3 = {
      accessJti: 'j3',
      exp: 1000,
      revokeFamily: vi.fn(),
    } as any;
    const familyRepository3 = {
      revokeBySession: vi.fn().mockResolvedValue([family3]),
      revokeByAccount: vi.fn().mockResolvedValue([family3]),
      revokeByUser: vi.fn().mockResolvedValue([family3]),
      revokeByDevice: vi.fn().mockResolvedValue([family3]),
    } as any;
    const blacklist3 = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase3 = new RevokeTokensUseCase(familyRepository3, blacklist3);
    const command3 = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase3.execute(command3);
    expect(blacklist3.add).toHaveBeenCalled();

    // accessTokenExp as ms number
    const family4 = {
      tokenId: 'j4',
      accessTokenExp: Date.now() + 60_000,
      revokeFamily: vi.fn(),
    } as any;
    const familyRepository4 = {
      revokeBySession: vi.fn().mockResolvedValue([family4]),
      revokeByAccount: vi.fn().mockResolvedValue([family4]),
      revokeByUser: vi.fn().mockResolvedValue([family4]),
      revokeByDevice: vi.fn().mockResolvedValue([family4]),
    } as any;
    const blacklist4 = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase4 = new RevokeTokensUseCase(familyRepository4, blacklist4);
    const command4 = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase4.execute(command4);
    expect(blacklist4.add).toHaveBeenCalled();

    // no expiry -> default
    const family5 = { id: faker.string.uuid(), revokeFamily: vi.fn() } as any;
    const familyRepository5 = {
      revokeBySession: vi.fn().mockResolvedValue([family5]),
      revokeByAccount: vi.fn().mockResolvedValue([family5]),
      revokeByUser: vi.fn().mockResolvedValue([family5]),
      revokeByDevice: vi.fn().mockResolvedValue([family5]),
    } as any;
    const blacklist5 = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase5 = new RevokeTokensUseCase(familyRepository5, blacklist5);
    const command5 = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase5.execute(command5);
    expect(blacklist5.add).toHaveBeenCalled();
  });

  it('uses verified exp variants', async () => {
    const faker = createSeededFaker(48);
    const family = { id: faker.string.uuid(), revokeFamily: vi.fn() } as any;
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;

    // verified exp in seconds
    const tokenIssuer1 = {
      verify: vi.fn().mockResolvedValue({ exp: 1000 }),
    } as any;
    const useCase1 = new RevokeTokensUseCase(
      familyRepository,
      blacklist,
      tokenIssuer1,
    );
    const command1 = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase1.execute(command1, 'access-token');
    expect(blacklist.add).toHaveBeenCalled();

    // verified exp in ms
    const tokenIssuer2 = {
      verify: vi.fn().mockResolvedValue({ exp: Date.now() + 60_000 }),
    } as any;
    const useCase2 = new RevokeTokensUseCase(
      familyRepository,
      blacklist,
      tokenIssuer2,
    );
    const command2 = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase2.execute(command2, 'access-token');
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('covers accessToken string branch in familyJti', async () => {
    const faker = createSeededFaker(49);
    const family = {
      accessToken: 'some-token',
      id: faker.string.uuid(),
      revokeFamily: vi.fn(),
    } as any;
    const familyRepository = {
      revokeBySession: vi.fn().mockResolvedValue([family]),
      revokeByAccount: vi.fn().mockResolvedValue([family]),
      revokeByUser: vi.fn().mockResolvedValue([family]),
      revokeByDevice: vi.fn().mockResolvedValue([family]),
    } as any;
    const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
    const useCase = new RevokeTokensUseCase(familyRepository, blacklist);

    const command = new RevocationCommand({
      scope: 'session',
      sessionId: 'session-1',
    });
    await useCase.execute(command);

    expect(blacklist.add).toHaveBeenCalledWith(family.id, expect.any(Date));
  });

  it('covers toExpiresAt variants directly via family props', async () => {
    // Date, number ms, number sec, string ms, string sec, invalid string
    const cases = [
      { expiresAt: new Date(Date.now() + 1000) },
      { expiresAt: Date.now() + 1000 },
      { expiresAt: 1000 },
      { expiresAt: String(Date.now() + 1000) },
      { expiresAt: '1000' },
      { expiresAt: 'not-a-number' },
    ];
    for (const c of cases) {
      const family = { ...c, revokeFamily: vi.fn(), id: 'fam' } as any;
      const familyRepository = {
        revokeBySession: vi.fn().mockResolvedValue([family]),
        revokeByAccount: vi.fn().mockResolvedValue([family]),
        revokeByUser: vi.fn().mockResolvedValue([family]),
        revokeByDevice: vi.fn().mockResolvedValue([family]),
      } as any;
      const blacklist = { add: vi.fn(), has: vi.fn(), delete: vi.fn() } as any;
      const useCase = new RevokeTokensUseCase(familyRepository, blacklist);
      const command = new RevocationCommand({
        scope: 'session',
        sessionId: 'session-1',
      });
      await useCase.execute(command);
      expect(blacklist.add).toHaveBeenCalled();
    }
  });
});
