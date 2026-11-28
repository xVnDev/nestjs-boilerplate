import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import {
  REFRESH_TOKEN_FAMILY_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { RevokeTokensUseCase } from '../src/modules/auth/use-cases/revoke-tokens.use-case.js';
import { RevocationCommand } from '../src/modules/auth/domain/value-objects/revocation-command.vo.js';
import { RefreshTokenFamily } from '../src/modules/auth/domain/entities/refresh-token-family.entity.js';
import { TOKEN_BLACKLIST } from '../src/modules/shared/ports/tokens.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';

describe('Auth revocation scopes (e2e)', () => {
  let app: INestApplication;
  let revokeUseCase: RevokeTokensUseCase;
  let familyRepo: any;
  let blacklist: any;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();

    revokeUseCase = moduleRef.get(RevokeTokensUseCase);
    familyRepo = moduleRef.get(REFRESH_TOKEN_FAMILY_REPOSITORY);
    blacklist = moduleRef.get(TOKEN_BLACKLIST);
  });

  afterAll(async () => {
    await app.close();
  });

  async function seed() {
    const faker = createSeededFaker(303);
    const account = faker.string.uuid();
    const userA = faker.string.uuid();
    const userB = faker.string.uuid();
    const families = [
      new RefreshTokenFamily({
        id: faker.string.uuid(),
        userId: userA,
        accountId: account,
        deviceId: 'device-1',
        sessionId: 'session-1',
        hash: 'hash-1',
      }),
      new RefreshTokenFamily({
        id: faker.string.uuid(),
        userId: userA,
        accountId: account,
        deviceId: 'device-1',
        sessionId: 'session-2',
        hash: 'hash-2',
      }),
      new RefreshTokenFamily({
        id: faker.string.uuid(),
        userId: userB,
        accountId: account,
        deviceId: 'device-2',
        sessionId: 'session-3',
        hash: 'hash-3',
      }),
    ];
    for (const family of families) {
      await familyRepo.save(family);
    }
    return { account, userA, userB, families };
  }

  it('session scope revokes only the targeted session', async () => {
    await seed();
    await revokeUseCase.execute(
      new RevocationCommand({ scope: 'session', sessionId: 'session-1' }),
    );

    expect((await familyRepo.findByHash('hash-1'))?.status).toBe('revoked');
    expect((await familyRepo.findByHash('hash-2'))?.status).toBe('active');
    expect((await familyRepo.findByHash('hash-3'))?.status).toBe('active');
  });

  it('device scope revokes all sessions on that device', async () => {
    await seed();
    await revokeUseCase.execute(
      new RevocationCommand({ scope: 'device', deviceId: 'device-1' }),
    );

    expect((await familyRepo.findByHash('hash-1'))?.status).toBe('revoked');
    expect((await familyRepo.findByHash('hash-2'))?.status).toBe('revoked');
    expect((await familyRepo.findByHash('hash-3'))?.status).toBe('active');
  });

  it('user scope revokes all of the user sessions but not another user', async () => {
    const { userA } = await seed();
    await revokeUseCase.execute(
      new RevocationCommand({ scope: 'user', userId: userA }),
    );

    expect((await familyRepo.findByHash('hash-1'))?.status).toBe('revoked');
    expect((await familyRepo.findByHash('hash-2'))?.status).toBe('revoked');
    expect((await familyRepo.findByHash('hash-3'))?.status).toBe('active');
  });

  it('account scope revokes every session for the account', async () => {
    const { account } = await seed();
    await revokeUseCase.execute(
      new RevocationCommand({ scope: 'account', accountId: account }),
    );

    expect((await familyRepo.findByHash('hash-1'))?.status).toBe('revoked');
    expect((await familyRepo.findByHash('hash-2'))?.status).toBe('revoked');
    expect((await familyRepo.findByHash('hash-3'))?.status).toBe('revoked');
  });

  it('blacklist TTL cleanup removes expired entries', async () => {
    const expiresAt = new Date(Date.now() - 1000);
    await blacklist.add('expired-jti', expiresAt);
    expect(await blacklist.has('expired-jti')).toBe(false);
  });
});
