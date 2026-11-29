import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { USER_REPOSITORY } from '../src/modules/shared/ports/tokens.js';
import type { UserRepository } from '../src/modules/shared/ports/user-repository.port.js';
import { LinkOrCreateUserUseCase } from '../src/modules/auth/use-cases/link-or-create-user.use-case.js';
import { StandardProfile } from '../src/modules/auth/domain/oauth2/standard-profile.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';

describe('oauth2 merge (e2e)', () => {
  let app: INestApplication;
  let users: UserRepository;
  let useCase: LinkOrCreateUserUseCase;
  const faker = createSeededFaker(99);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    users = app.get(USER_REPOSITORY);
    useCase = app.get(LinkOrCreateUserUseCase);
  });

  afterAll(async () => {
    await app.close();
  });

  it('first-time sub creates one user', async () => {
    const email = faker.internet.email().toLowerCase();
    const profile = new StandardProfile({
      sub: `google:${faker.string.uuid()}`,
      email,
      emailVerified: false,
      provider: 'google',
      displayName: 'User',
    });
    const created = await useCase.execute(profile);
    expect(created.email).toBe(email);
    const found = await users.findBySub(new Sub(profile.sub));
    expect(found?.id).toBe(created.id);
  });

  it('verified email merges into exactly one existing row', async () => {
    const email = faker.internet.email().toLowerCase();
    const existing = User.createLocal({
      id: faker.string.uuid(),
      sub: Sub.fromLocal(faker.string.uuid()),
      email,
      passwordHash: 'hash',
      isActive: true,
    });
    await users.save(existing);

    const profile = new StandardProfile({
      sub: `google:${faker.string.uuid()}`,
      email,
      emailVerified: true,
      provider: 'google',
      displayName: 'User',
    });
    const merged = await useCase.execute(profile);
    expect(merged.id).toBe(existing.id);

    const bySub = await users.findBySub(new Sub(profile.sub));
    expect(bySub?.id).toBe(existing.id);

    const all = await users.findAll({ page: 1, pageSize: 1000 });
    const withEmail = all.filter((u) => u.email === email);
    expect(withEmail.length).toBe(1);
  });

  it('unverified email never merges and creates no duplicate', async () => {
    const email = faker.internet.email().toLowerCase();
    const existing = User.createLocal({
      id: faker.string.uuid(),
      sub: Sub.fromLocal(faker.string.uuid()),
      email,
      passwordHash: 'hash',
      isActive: true,
    });
    await users.save(existing);

    const profile = new StandardProfile({
      sub: `google:${faker.string.uuid()}`,
      email,
      emailVerified: false,
      provider: 'google',
      displayName: 'User',
    });
    await expect(useCase.execute(profile)).rejects.toBeTruthy();

    const all = await users.findAll({ page: 1, pageSize: 1000 });
    const withEmail = all.filter((u) => u.email === email);
    expect(withEmail.length).toBe(1);
  });

  it('repeat callback with same sub is idempotent', async () => {
    const sub = `google:${faker.string.uuid()}`;
    const email = faker.internet.email().toLowerCase();
    const profile = new StandardProfile({
      sub,
      email,
      emailVerified: false,
      provider: 'google',
      displayName: 'User',
    });
    const first = await useCase.execute(profile);
    const second = await useCase.execute(profile);
    expect(second.id).toBe(first.id);
  });
});
