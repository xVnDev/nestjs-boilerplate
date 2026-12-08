import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupOpenApi } from './../src/common/setup/index.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    setupOpenApi(app);
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it.each([
    ['admin', 'Admin API'],
    ['user', 'User API'],
  ])('serves the %s OpenAPI document', async (audience, title) => {
    const response = await request(app.getHttpServer())
      .get(`/api/docs/${audience}-json`)
      .expect(200);

    expect(response.body.info.title).toBe(title);
  });

  afterEach(async () => {
    await app.close();
  });
});
