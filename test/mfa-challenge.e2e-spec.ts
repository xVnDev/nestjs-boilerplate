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

describe('MFA challenge (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(100);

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

  it('issues challenge for enrolled user and verifies with TOTP', async () => {
    const { email, password, user } = await seedUser();

    // enroll
    const enrollRes = await request(app.getHttpServer())
      .post('/mfa/totp/enroll')
      .send({ userId: user.id })
      .expect(200);
    const secret = enrollRes.body.secret;

    // toggle enable with valid code
    const code0 = generateSync({
      secret,
      epoch: Math.floor(Date.now() / 1000),
    });
    await request(app.getHttpServer())
      .post('/mfa/totp/toggle')
      .send({ userId: user.id, token: code0 })
      .expect(200);

    // login yields challenge
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const challenge =
      loginRes.body.challengeToken ??
      loginRes.body.challenge ??
      loginRes.body.mfaToken;
    expect(challenge).toBeTruthy();

    // verify with TOTP
    const code1 = generateSync({
      secret,
      epoch: Math.floor(Date.now() / 1000),
    });
    const verifyRes = await request(app.getHttpServer())
      .post('/mfa/totp/verify')
      .send({ challengeToken: challenge, token: code1 })
      .expect(200);
    expect(
      verifyRes.body.accessToken ?? verifyRes.body.tokens?.accessToken,
    ).toBeTruthy();

    // replay challenge rejected
    await request(app.getHttpServer())
      .post('/mfa/totp/verify')
      .send({ challengeToken: challenge, token: code1 })
      .expect(400);
  });
});
