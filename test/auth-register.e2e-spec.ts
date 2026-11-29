import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { DomainExceptionFilter } from '../src/common/filters/index.js';

describe('Auth register (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(41);
  const password = 'Password123!';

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

  it('registers a new user (201)', async () => {
    const uniqueEmail = faker.internet.email().toLowerCase();
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: uniqueEmail, password })
      .expect(201);
    expect(response.body).not.toHaveProperty('password');
    expect(response.body).not.toHaveProperty('passwordHash');
  });

  it('returns 409 on duplicate email', async () => {
    const dupEmail = faker.internet.email().toLowerCase();
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: dupEmail, password })
      .expect(201);
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: dupEmail, password })
      .expect(409);
  });

  it('returns 400 on malformed payload', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email: 'not-an-email' })
      .expect(400);
  });
});
