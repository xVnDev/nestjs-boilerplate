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

describe('Self unlock (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(71);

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

  async function seedUser() {
    const email = faker.internet.email().toLowerCase();
    const password = 'Password123!';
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
    return { email, password, user };
  }

  it('unlocks account with reset token and rejects replay / missing token', async () => {
    const { email, password } = await seedUser();

    // Lock account
    for (let i = 0; i < 6; i++) {
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email, password: 'wrong-password' });
    }
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(401);

    // Request reset token
    const queue = app.get(QUEUE) as any;
    const enqueueSpy = vi.spyOn(queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);
    const call = enqueueSpy.mock.calls.find((c) => c[0] === 'mail');
    const token = (call?.[1] as any)?.token;
    enqueueSpy.mockRestore();
    expect(token).toBeTruthy();

    // Unlock succeeds
    await request(app.getHttpServer())
      .post('/auth/unlock')
      .send({ token })
      .expect(200);

    // Login works again
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    // Replay rejected
    await request(app.getHttpServer())
      .post('/auth/unlock')
      .send({ token })
      .expect(400);

    // Direct unlock without token
    await request(app.getHttpServer())
      .post('/auth/unlock')
      .send({})
      .expect(401);
  });
});
