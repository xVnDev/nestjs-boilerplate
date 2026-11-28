import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import {
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';
import { DomainExceptionFilter } from '../src/common/filters/index.js';

describe('Auth logout (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(202);
  const email = faker.internet.email().toLowerCase();
  const password = faker.internet.password({ length: 12 });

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

    const users = moduleRef.get(USER_REPOSITORY);
    const hasher = moduleRef.get(PASSWORD_HASHER);
    const hash = await hasher.hash(password);
    const user = User.createLocal({
      id: faker.string.uuid(),
      sub: Sub.fromLocal(faker.string.uuid()),
      email,
      passwordHash: hash,
      isActive: true,
    });
    await users.save(user);
  });

  afterAll(async () => {
    await app.close();
  });

  async function login() {
    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return {
      accessToken: response.body.accessToken as string,
      refreshToken: response.body.refreshToken as string,
    };
  }

  it('invalidates the access and refresh tokens after logout', async () => {
    const { accessToken, refreshToken } = await login();

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken })
      .expect(401);
  });

  it('keeps a second session valid', async () => {
    const first = await login();
    const second = await login();

    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${first.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/auth/refresh')
      .send({ refreshToken: second.refreshToken })
      .expect(200);
  });
});
