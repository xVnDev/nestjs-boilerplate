import { Test } from '@nestjs/testing';
import { ValidationPipe } from '@nestjs/common';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { SecurityModule } from '../src/modules/security/security.module.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';

describe('TOTP enrollment (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        SecurityModule,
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

  it('enrolls and returns uri shape, requires confirmation', async () => {
    const res = await request(app.getHttpServer())
      .post('/mfa/totp/enroll')
      .send({ userId: 'user-1' })
      .expect(200);
    expect(res.body.secret).toBeTruthy();
    expect(res.body.uri).toMatch(/^otpauth:\/\/totp\//);
    expect(res.body.requiresConfirmation).toBe(true);
  });

  it('toggle rejects invalid code', async () => {
    await request(app.getHttpServer())
      .post('/mfa/totp/enroll')
      .send({ userId: 'user-2' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/mfa/totp/toggle')
      .send({ userId: 'user-2', token: '000000' })
      .expect(400);
  });
});
