import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { setupCsrf } from '../src/common/setup/index.js';

describe('CSRF protection (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupCsrf(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('rejects a cross-site state-changing request', async () => {
    const response = await request(app.getHttpServer())
      .post('/')
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(403);

    expect(response.body).toMatchObject({
      statusCode: 403,
      errorCode: 'forbidden',
      message: 'You are not allowed to do that',
    });
  });

  it('rejects a state-changing request whose origin does not match the host', async () => {
    await request(app.getHttpServer())
      .post('/')
      .set('Origin', 'https://evil.test')
      .expect(403);
  });

  it('lets a same-origin state-changing request through', async () => {
    await request(app.getHttpServer())
      .post('/')
      .set('Sec-Fetch-Site', 'same-origin')
      .expect(404);
  });

  it('lets a client without browser headers through', async () => {
    await request(app.getHttpServer()).post('/').expect(404);
  });

  it('never checks safe methods', async () => {
    await request(app.getHttpServer())
      .get('/')
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(200);
  });
});
