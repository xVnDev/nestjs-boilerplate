import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { DomainExceptionFilter } from '../src/common/filters/index.js';
import {
  PASSWORD_HASHER,
  QUEUE,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';

describe('Auth forgot password (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(151);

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

  it('returns 202 and queues a mail job for a known email', async () => {
    const email = faker.internet.email().toLowerCase();
    const users = app.get(USER_REPOSITORY) as any;
    const hasher = app.get(PASSWORD_HASHER) as any;
    const queue = app.get(QUEUE) as any;
    const spy = vi.spyOn(queue, 'enqueue');
    const user = User.createLocal({
      id: faker.string.uuid(),
      sub: Sub.fromLocal(faker.string.uuid()),
      email,
      passwordHash: await hasher.hash('Password123!'),
      isActive: true,
      emailVerified: true,
    });
    await users.save(user);

    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);

    expect(spy).toHaveBeenCalledWith(
      'mail',
      expect.objectContaining({ token: expect.any(String), userId: user.id }),
    );
    spy.mockRestore();
  });

  it('returns 202 and queues no mail job for an unknown email', async () => {
    const queue = app.get(QUEUE) as any;
    const spy = vi.spyOn(queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'no-such-user@example.com' })
      .expect(202);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('returns 400 on malformed payload', async () => {
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'bad' })
      .expect(400);
  });
});
