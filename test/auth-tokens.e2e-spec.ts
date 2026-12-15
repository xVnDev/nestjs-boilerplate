import request from 'supertest';
import type { TokenPair } from '@nestjs/authentication';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { DEFAULT_PASSWORD, issueTokens, signUp } from './helpers/auth.js';
import { http, testEmail } from './helpers/http.js';

const enabled = isDbE2eEnabled();

describe.skipIf(!enabled)('Auth tokens (e2e)', () => {
  let ctx: TestAppContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  beforeEach(async () => {
    await resetTestState(ctx);
  });

  it('rotates refresh token and rejects reuse of an old token', async () => {
    const address = testEmail('rotate');
    await signUp(ctx, address);

    const first = await issueTokens(ctx, address);
    const refreshed = await request(http(ctx.app))
      .post('/auth/token/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(200);
    const second = refreshed.body as TokenPair;

    // New access token works.
    await request(http(ctx.app))
      .get('/me')
      .set('Authorization', `Bearer ${second.accessToken}`)
      .expect(200);

    // Reusing the old (already-rotated) refresh token revokes the family.
    await request(http(ctx.app))
      .post('/auth/token/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(401);

    // The token minted by the rotation is also dead after reuse detection.
    await request(http(ctx.app))
      .post('/auth/token/refresh')
      .send({ refreshToken: second.refreshToken })
      .expect(401);
  });

  it('revokes a refresh token family explicitly', async () => {
    const address = testEmail('revoke');
    await signUp(ctx, address);
    const pair = await issueTokens(ctx, address);

    await request(http(ctx.app))
      .post('/auth/token/revoke')
      .send({ refreshToken: pair.refreshToken })
      .expect(204);

    await request(http(ctx.app))
      .post('/auth/token/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(401);
  });

  it('rejects an expired refresh token', async () => {
    const address = testEmail('expired-refresh');
    await signUp(ctx, address);
    const pair = await issueTokens(ctx, address);

    // Expire the refresh token row (and its family window) in the past.
    await ctx.dataSource.query(
      `UPDATE "refresh_tokens"
          SET "expires_at" = now() - interval '1 hour',
              "family_expires_at" = now() - interval '1 hour'`,
    );

    await request(http(ctx.app))
      .post('/auth/token/refresh')
      .send({ refreshToken: pair.refreshToken })
      .expect(401);
  });

  it('rejects an access token after its signing record is no longer valid (wrong secret shape is 401)', async () => {
    const address = testEmail('bad-access');
    await signUp(ctx, address);
    await issueTokens(ctx, address);

    await request(http(ctx.app))
      .get('/me')
      .set('Authorization', 'Bearer not-a-real-jwt')
      .expect(401);
  });

  it('issues tokens only for valid credentials', async () => {
    const address = testEmail('cred');
    await signUp(ctx, address);

    await request(http(ctx.app))
      .post('/auth/token')
      .send({ email: address, password: 'wrong-password' })
      .expect(401);

    const pair = await issueTokens(ctx, address, DEFAULT_PASSWORD);
    expect(pair.accessToken).toEqual(expect.any(String));
    expect(pair.refreshToken).toEqual(expect.any(String));
  });
});
