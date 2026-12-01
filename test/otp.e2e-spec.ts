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
import { OTP } from '../src/modules/security/domain/ports/otp.port.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';

describe('OTP (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(203);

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

  it('request returns 202 and does not leak existence', async () => {
    const { user } = await seedUser();
    await request(app.getHttpServer())
      .post('/mfa/otp/request')
      .send({ subject: user.email, email: user.email })
      .expect(202);
    await request(app.getHttpServer())
      .post('/mfa/otp/request')
      .send({ subject: 'nope@example.test', email: 'nope@example.test' })
      .expect(202);
  });

  it('valid code issues tokens', async () => {
    const { user } = await seedUser();
    const otp = app.get(OTP) as any;
    const code = await otp.issue(user.email, 'login');
    const res = await request(app.getHttpServer())
      .post('/mfa/otp/verify')
      .send({ subject: user.email, email: user.email, code })
      .expect(200);
    expect(res.body.accessToken ?? res.body.tokens?.accessToken).toBeTruthy();
  });

  it('wrong code rejected', async () => {
    const { user } = await seedUser();
    await (app.get(OTP) as any).issue(user.email, 'login');
    await request(app.getHttpServer())
      .post('/mfa/otp/verify')
      .send({ subject: user.email, email: user.email, code: '000000' })
      .expect(400);
  });

  it('replay rejected', async () => {
    const { user } = await seedUser();
    const otp = app.get(OTP) as any;
    const code = await otp.issue(user.email, 'login');
    await request(app.getHttpServer())
      .post('/mfa/otp/verify')
      .send({ subject: user.email, email: user.email, code })
      .expect(200);
    await request(app.getHttpServer())
      .post('/mfa/otp/verify')
      .send({ subject: user.email, email: user.email, code })
      .expect(400);
  });
});
