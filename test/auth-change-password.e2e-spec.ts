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
  TOKEN_ISSUER,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';

describe('Auth change password (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(62);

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

  async function seedUser(password = 'Password123!') {
    const email = faker.internet.email().toLowerCase();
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

  async function login(email: string, password: string) {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body.accessToken as string;
  }

  it('returns 401 without a token', async () => {
    await request(app.getHttpServer())
      .post('/auth/change-password')
      .send({ currentPassword: 'Password123!', newPassword: 'NewPassword123!' })
      .expect(401);
  });

  it('returns 400 on weak new password', async () => {
    const { email, password } = await seedUser();
    const token = await login(email, password);
    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: password, newPassword: 'short' })
      .expect(400);
  });

  it('returns 400/401 on wrong current password', async () => {
    const { email, password } = await seedUser();
    const token = await login(email, password);
    const res = await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'WrongPassword123!', newPassword: 'NewPassword123!' });
    expect([400, 401]).toContain(res.status);
  });

  it('changes password, revokes tokens and allows new login', async () => {
    const { email, password } = await seedUser();
    const token = await login(email, password);
    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: password, newPassword: 'NewPassword123!' })
      .expect(200);

    // old token rejected
    await request(app.getHttpServer())
      .post('/auth/logout') // or any protected? logout may not verify blacklist? Use protected endpoint
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(401);

    // new password login works
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'NewPassword123!' })
      .expect(200);
  });
});
