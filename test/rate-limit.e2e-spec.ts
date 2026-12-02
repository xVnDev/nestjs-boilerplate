/**
 * @file E2E: independent per-IP + per-account rate limiting.
 */

import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';

async function createApp(
  env: Record<string, string>,
): Promise<INestApplication> {
  const saved = { ...process.env };
  Object.assign(process.env, env);
  try {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    app.getHttpAdapter().getInstance().set('trust proxy', true);
    await app.init();
    return app;
  } finally {
    process.env = saved as NodeJS.ProcessEnv;
  }
}

describe('Dual rate limiting (e2e)', () => {
  it('account-only: many IPs to one account → 429 (account dimension), Retry-After', async () => {
    const app = await createApp({
      THROTTLE_LIMIT: '1000', // IP dimension effectively disabled
      THROTTLE_TTL_MS: '60000',
      RATE_LIMIT_ACCOUNT_LIMIT: '2',
      RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: '60',
    });
    try {
      const server = app.getHttpServer();
      const body = { email: 'victim@example.com', password: 'password123' };
      // many source IPs, one account
      await request(server)
        .post('/auth/login')
        .set('X-Forwarded-For', '198.51.100.1')
        .send(body)
        .expect(401);
      await request(server)
        .post('/auth/login')
        .set('X-Forwarded-For', '198.51.100.2')
        .send(body)
        .expect(401);
      const res = await request(server)
        .post('/auth/login')
        .set('X-Forwarded-For', '198.51.100.3')
        .send(body)
        .expect(429);
      expect(res.headers['retry-after']).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it('IP-only: one IP across accounts → 429 (IP dimension), not relying on account', async () => {
    const app = await createApp({
      THROTTLE_LIMIT: '2',
      THROTTLE_TTL_MS: '60000',
      RATE_LIMIT_ACCOUNT_LIMIT: '1000', // account dimension effectively disabled
      RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: '60',
    });
    try {
      const server = app.getHttpServer();
      const ip = '203.0.113.50';
      // one IP, many distinct accounts
      await request(server)
        .post('/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email: 'a1@example.com', password: 'password123' })
        .expect(401);
      await request(server)
        .post('/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email: 'a2@example.com', password: 'password123' })
        .expect(401);
      const res = await request(server)
        .post('/auth/login')
        .set('X-Forwarded-For', ip)
        .send({ email: 'a3@example.com', password: 'password123' })
        .expect(429);
      expect(res.headers['retry-after']).toBeDefined();
    } finally {
      await app.close();
    }
  });

  it('allowed traffic passes when within both limits', async () => {
    const app = await createApp({
      THROTTLE_LIMIT: '1000',
      THROTTLE_TTL_MS: '60000',
      RATE_LIMIT_ACCOUNT_LIMIT: '100',
      RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: '60',
    });
    try {
      // not 429: invalid credentials (401) proves the request reached the handler
      await request(app.getHttpServer())
        .post('/auth/login')
        .send({ email: 'ok@example.com', password: 'password123' })
        .expect(401);
    } finally {
      await app.close();
    }
  });
});
