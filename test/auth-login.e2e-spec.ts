import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import {
  PASSWORD_HASHER,
  QUEUE,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';
import { DomainExceptionFilter } from '../src/common/filters/index.js';

describe('Auth login (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(31);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    app.useGlobalFilters(new DomainExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns 200 + tokens for a verified user', async () => {
    const email = faker.internet.email().toLowerCase();
    const password = faker.internet.password({ length: 12 });

    const users = app.get(USER_REPOSITORY) as any;
    const hasher = app.get(PASSWORD_HASHER) as any;
    const hash = await hasher.hash(password);
    const user = User.createLocal({
      id: faker.string.uuid(),
      sub: Sub.fromLocal(faker.string.uuid()),
      email,
      passwordHash: hash,
      isActive: true,
      emailVerified: true,
    });
    await users.save(user);

    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    expect(response.body).toHaveProperty('accessToken');
    expect(response.body).toHaveProperty('refreshToken');
  });

  it('returns 202 + one queued verification mail for an unverified user', async () => {
    const email = faker.internet.email().toLowerCase();
    const password = faker.internet.password({ length: 12 });

    const users = app.get(USER_REPOSITORY) as any;
    const hasher = app.get(PASSWORD_HASHER) as any;
    const queue = app.get(QUEUE) as any;
    const enqueueSpy = vi.spyOn(queue, 'enqueue');
    const hash = await hasher.hash(password);
    const user = User.createLocal({
      id: faker.string.uuid(),
      sub: Sub.fromLocal(faker.string.uuid()),
      email,
      passwordHash: hash,
      isActive: true,
      emailVerified: false,
    });
    await users.save(user);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(202);

    expect(enqueueSpy).toHaveBeenCalledWith(
      'mail',
      expect.objectContaining({ userId: user.id }),
    );
    enqueueSpy.mockRestore();
  });

  it('returns 401 for invalid credentials', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'no-such-user@example.com', password: 'wrongpassword' })
      .expect(401);
  });

  it('rejects malformed payloads', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'bad' })
      .expect(400);
  });
});
