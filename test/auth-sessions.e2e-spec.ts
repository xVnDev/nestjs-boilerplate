import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { signIn, signUp } from './helpers/auth.js';
import { http, testEmail } from './helpers/http.js';

const enabled = isDbE2eEnabled();

describe.skipIf(!enabled)('Auth sessions (e2e)', () => {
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

  it('lists sessions, revokes one session, and keeps the others', async () => {
    const address = testEmail('sessions');
    const { cookie: first } = await signUp(ctx, address);
    const { cookie: second } = await signIn(ctx, address);

    const listed = await request(http(ctx.app))
      .get('/auth/sessions')
      .set('Cookie', first)
      .expect(200);

    expect(listed.body.sessions).toHaveLength(2);
    const current = listed.body.sessions.find(
      (s: { current: boolean }) => s.current,
    );
    const other = listed.body.sessions.find(
      (s: { current: boolean }) => !s.current,
    );
    expect(current).toBeDefined();
    expect(other).toBeDefined();

    await request(http(ctx.app)).get('/me').set('Cookie', second).expect(200);

    await request(http(ctx.app))
      .delete(`/auth/sessions/${other.id}`)
      .set('Cookie', first)
      .expect(204);

    await request(http(ctx.app)).get('/me').set('Cookie', second).expect(401);
    await request(http(ctx.app)).get('/me').set('Cookie', first).expect(200);
  });

  it('revokes every session on sign-out-everywhere', async () => {
    const address = testEmail('everywhere');
    const { cookie: first } = await signUp(ctx, address);
    const { cookie: second } = await signIn(ctx, address);

    await request(http(ctx.app))
      .post('/auth/sign-out-everywhere')
      .set('Cookie', first)
      .expect(204);

    await request(http(ctx.app)).get('/me').set('Cookie', first).expect(401);
    await request(http(ctx.app)).get('/me').set('Cookie', second).expect(401);
  });

  it('rejects an expired idle session', async () => {
    const address = testEmail('idle');
    const { cookie } = await signUp(ctx, address);

    await ctx.dataSource.query(
      `UPDATE "sessions" SET "last_active_at" = now() - interval '2 days'`,
    );

    await request(http(ctx.app)).get('/me').set('Cookie', cookie).expect(401);
  });

  it('rejects a session past absolute TTL even when recently active', async () => {
    const address = testEmail('absolute');
    const { cookie } = await signUp(ctx, address);

    await ctx.dataSource.query(
      `UPDATE "sessions"
          SET "expires_at" = now() - interval '1 hour',
              "last_active_at" = now()`,
    );

    await request(http(ctx.app)).get('/me').set('Cookie', cookie).expect(401);
  });

  it('returns 404 when revoking another user session or unknown id', async () => {
    const { cookie } = await signUp(ctx, testEmail('owner'));
    const stranger = await signUp(ctx, testEmail('stranger'));
    const strangerSessions = await request(http(ctx.app))
      .get('/auth/sessions')
      .set('Cookie', stranger.cookie)
      .expect(200);

    await request(http(ctx.app))
      .delete(`/auth/sessions/${strangerSessions.body.sessions[0].id}`)
      .set('Cookie', cookie)
      .expect(404);

    await request(http(ctx.app))
      .delete(`/auth/sessions/${randomUUID()}`)
      .set('Cookie', cookie)
      .expect(404);
  });

  it('sign-out is idempotent for guests', async () => {
    await request(http(ctx.app)).post('/auth/sign-out').expect(204);
  });
});
