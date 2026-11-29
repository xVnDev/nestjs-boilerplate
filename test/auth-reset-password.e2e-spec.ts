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
  PASSWORD_RESET_TOKEN,
  QUEUE,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';

describe('Auth reset password (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(61);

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
    return { email, password, user, users, hasher };
  }

  it('resets password and rejects replay/expired/invalid tokens', async () => {
    const { email } = await seedUser();
    const queue = app.get(QUEUE) as any;
    const enqueueSpy = vi.spyOn(queue, 'enqueue');

    // Request reset
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);

    const call = enqueueSpy.mock.calls.find((c) => c[0] === 'mail');
    const token = (call?.[1] as any)?.token;
    enqueueSpy.mockRestore();
    expect(token).toBeTruthy();

    // Successful reset
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: 'NewPassword123!' })
      .expect(200);

    // Replay rejected
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: 'Another123!' })
      .expect(400);

    // Invalid token
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token: 'invalid-token', newPassword: 'Another123!' })
      .expect(400);
  });

  it('returns 400 on malformed payload', async () => {
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token: '' })
      .expect(400);
  });

  it('rejects an expired token', async () => {
    const { user } = await seedUser();
    const resetTokens = app.get(PASSWORD_RESET_TOKEN) as any;
    const token = await resetTokens.issue(user.id, 0);
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: 'NewPassword123!' })
      .expect(400);
  });

  it('revokes previously issued access tokens after reset', async () => {
    const { email, password } = await seedUser();
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const accessToken = loginRes.body.accessToken as string;
    expect(accessToken).toBeTruthy();

    const queue = app.get(QUEUE) as any;
    const enqueueSpy = vi.spyOn(queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);
    const call = enqueueSpy.mock.calls.find((c) => c[0] === 'mail');
    const token = (call?.[1] as any)?.token as string;
    enqueueSpy.mockRestore();
    expect(token).toBeTruthy();

    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: 'NewPassword123!' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect(401);
  });
});
