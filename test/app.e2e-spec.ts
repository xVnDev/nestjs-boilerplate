import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { setupOpenApi } from './../src/common/setup/index.js';
import { securityHeadersConfig } from './../src/config/index.js';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useSecurityHeaders(securityHeadersConfig);
    setupOpenApi(app);
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('sets the security headers on every response', async () => {
    const response = await request(app.getHttpServer()).get('/').expect(200);

    expect(response.headers).toMatchObject({
      'content-security-policy':
        "default-src 'self';base-uri 'self';font-src 'self' https: data:;" +
        "form-action 'self';frame-ancestors 'none';img-src 'self' data:;" +
        "object-src 'none';script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net;" +
        "script-src-attr 'none';style-src 'self' https: 'unsafe-inline';" +
        'upgrade-insecure-requests',
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-resource-policy': 'same-origin',
      'origin-agent-cluster': '?1',
      'referrer-policy': 'strict-origin-when-cross-origin',
      'strict-transport-security': 'max-age=31536000; includeSubDomains',
      'x-content-type-options': 'nosniff',
      'x-dns-prefetch-control': 'off',
      'x-download-options': 'noopen',
      'x-frame-options': 'DENY',
      'x-permitted-cross-domain-policies': 'none',
      'x-xss-protection': '0',
    });
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('sets the security headers on a 404 response', async () => {
    const response = await request(app.getHttpServer())
      .get('/missing')
      .expect(404);

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.body).toEqual({
      statusCode: 404,
      errorCode: 'not_found',
      message: 'The resource was not found',
      requestId: '',
    });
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
