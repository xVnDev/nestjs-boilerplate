import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import {
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';

describe('Magic link (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(304);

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

  it('request returns generic 202 for known and unknown', async () => {
    const { user } = await seedUser();
    await request(app.getHttpServer())
      .post('/auth/magic-link/request')
      .send({ subject: user.email, email: user.email })
      .expect(202);
    await request(app.getHttpServer())
      .post('/auth/magic-link/request')
      .send({ subject: 'nope@example.test', email: 'nope@example.test' })
      .expect(202);
  });

  it('verify issues tokens and replay rejected', async () => {
    const { user } = await seedUser();
    // request
    await request(app.getHttpServer())
      .post('/auth/magic-link/request')
      .send({ subject: user.email, email: user.email })
      .expect(202);

    // We need the token. Use MagicLinkToken port via app.
    const { MAGIC_LINK_TOKEN } =
      await import('../src/modules/security/domain/ports/magic-link-token.port.js');
    const tokenPort = app.get(MAGIC_LINK_TOKEN) as any;
    const token = await tokenPort.issue(user.email, 'login');

    const res = await request(app.getHttpServer())
      .get('/auth/magic-link/verify')
      .query({ token })
      .expect(200);
    expect(res.body.accessToken ?? res.body.tokens?.accessToken).toBeTruthy();

    // replay
    await request(app.getHttpServer())
      .get('/auth/magic-link/verify')
      .query({ token })
      .expect(400);
  });

  it('expired/malformed token returns 400', async () => {
    await request(app.getHttpServer())
      .get('/auth/magic-link/verify')
      .query({ token: 'not-a-token' })
      .expect(400);
  });
});
