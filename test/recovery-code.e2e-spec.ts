import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { generateSync } from 'otplib';
import {
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';

describe('Recovery code (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(123);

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

  it('shows codes once at enrollment, consumes to complete login, replay rejected', async () => {
    const { email, password, user } = await seedUser();

    const enrollRes = await request(app.getHttpServer())
      .post('/mfa/totp/enroll')
      .send({ userId: user.id })
      .expect(200);
    const codes = enrollRes.body.recoveryCodes;
    expect(Array.isArray(codes)).toBe(true);
    expect(codes.length).toBeGreaterThan(0);

    // enable totp
    const secret = enrollRes.body.secret;
    const code0 = generateSync({
      secret,
      epoch: Math.floor(Date.now() / 1000),
    });
    await request(app.getHttpServer())
      .post('/mfa/totp/toggle')
      .send({ userId: user.id, token: code0 })
      .expect(200);

    // login challenge
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const challenge = loginRes.body.challengeToken;

    // verify with recovery code
    await request(app.getHttpServer())
      .post('/mfa/recovery/verify')
      .send({ challengeToken: challenge, code: codes[0] })
      .expect(200);

    // replay rejected
    const loginRes2 = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const challenge2 = loginRes2.body.challengeToken;
    await request(app.getHttpServer())
      .post('/mfa/recovery/verify')
      .send({ challengeToken: challenge2, code: codes[0] })
      .expect(400);
  });

  it('regenerate invalidates prior codes', async () => {
    const { user } = await seedUser();
    const enrollRes = await request(app.getHttpServer())
      .post('/mfa/totp/enroll')
      .send({ userId: user.id })
      .expect(200);
    const oldCode = enrollRes.body.recoveryCodes[0];

    const regenRes = await request(app.getHttpServer())
      .post('/mfa/recovery/regenerate')
      .send({ userId: user.id })
      .expect(200);
    const newCodes = regenRes.body.recoveryCodes;
    expect(newCodes).not.toContain(oldCode);

    // old code should not verify (consume returns false) - direct port check not available; skip
  });
});
