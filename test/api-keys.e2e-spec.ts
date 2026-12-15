import { createHash, randomUUID } from 'node:crypto';
import request from 'supertest';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { createApiKeyRow, createCustomer } from './helpers/factories.js';
import { http } from './helpers/http.js';

const enabled = isDbE2eEnabled();
// The authentication package stores key hashes as base64url SHA-256.
const hashOf = (key: string): string =>
  createHash('sha256').update(key).digest('base64url');

describe.skipIf(!enabled)('API keys (e2e)', () => {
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

  /** The provider records a hit asynchronously; wait for the row to settle. */
  async function lastUsedOf(id: string): Promise<string> {
    for (let i = 0; i < 40; i += 1) {
      const [row] = await ctx.dataSource.query<{ last_used_at: Date | null }[]>(
        'SELECT last_used_at FROM api_keys WHERE id = $1',
        [id],
      );

      if (row?.last_used_at) {
        return new Date(row.last_used_at).toISOString();
      }

      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    throw new Error('The API key never recorded a last-used time');
  }

  it('shows the secret once and lists the key without it', async () => {
    const owner = await createCustomer(ctx, 'api-key-secret');

    const created = await request(http(ctx.app))
      .post('/auth/api-keys')
      .set('Cookie', owner.cookie)
      .send({ name: 'Deploy script', scopes: ['read'] })
      .expect(201);
    expect(created.body).toMatchObject({
      id: expect.any(String),
      key: expect.stringMatching(/^cat_/),
      name: 'Deploy script',
      scopes: ['read'],
      createdAt: expect.any(String),
      expiresAt: expect.any(String),
      lastUsedAt: null,
      revokedAt: null,
    });
    expect(
      new Date(created.body.expiresAt).getTime() -
        new Date(created.body.createdAt).getTime(),
    ).toBe(90 * 24 * 60 * 60 * 1000);

    const [row] = await ctx.dataSource.query<
      { hash: string; scopes: string[] }[]
    >('SELECT hash, scopes FROM api_keys WHERE id = $1', [created.body.id]);
    expect(row?.hash).toBe(hashOf(created.body.key));
    expect(row?.scopes).toEqual(['read']);

    const listed = await request(http(ctx.app))
      .get('/auth/api-keys')
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(listed.body).toEqual([
      expect.objectContaining({
        id: created.body.id,
        name: 'Deploy script',
        scopes: ['read'],
        lastUsedAt: null,
        revokedAt: null,
      }),
    ]);
    expect(JSON.stringify(listed.body)).not.toContain(created.body.key);
    expect(JSON.stringify(listed.body)).not.toContain('"key"');

    await request(http(ctx.app))
      .post('/auth/api-keys')
      .set('Cookie', owner.cookie)
      .send({ scopes: ['admin'] })
      .expect(400);
  });

  it('records last use at most once a minute', async () => {
    const owner = await createCustomer(ctx, 'api-key-last-used');
    const created = await request(http(ctx.app))
      .post('/auth/api-keys')
      .set('Cookie', owner.cookie)
      .send()
      .expect(201);
    expect(created.body.scopes).toEqual(['read', 'write']);

    await request(http(ctx.app))
      .get('/me')
      .set('Authorization', `Bearer ${created.body.key}`)
      .expect(200);
    const first = await lastUsedOf(created.body.id);

    await request(http(ctx.app))
      .get('/me')
      .set('Authorization', `Bearer ${created.body.key}`)
      .expect(200);
    expect(await lastUsedOf(created.body.id)).toBe(first);
  });

  it('revokes a key softly, for its owner only', async () => {
    const owner = await createCustomer(ctx, 'api-key-owner');
    const stranger = await createCustomer(ctx, 'api-key-stranger');
    const created = await request(http(ctx.app))
      .post('/auth/api-keys')
      .set('Cookie', owner.cookie)
      .send()
      .expect(201);
    const bearer = `Bearer ${created.body.key}`;

    await request(http(ctx.app))
      .get('/me')
      .set('Authorization', bearer)
      .expect(200);
    await request(http(ctx.app))
      .delete(`/auth/api-keys/${created.body.id}`)
      .set('Cookie', stranger.cookie)
      .expect(404);

    await request(http(ctx.app))
      .delete(`/auth/api-keys/${created.body.id}`)
      .set('Cookie', owner.cookie)
      .expect(204);

    const listed = await request(http(ctx.app))
      .get('/auth/api-keys')
      .set('Cookie', owner.cookie)
      .expect(200);
    expect(listed.body).toEqual([
      expect.objectContaining({
        id: created.body.id,
        revokedAt: expect.any(String),
      }),
    ]);
    await request(http(ctx.app))
      .get('/me')
      .set('Authorization', bearer)
      .expect(401);
    await request(http(ctx.app))
      .delete(`/auth/api-keys/${created.body.id}`)
      .set('Cookie', owner.cookie)
      .expect(404);

    const other = await request(http(ctx.app))
      .get('/auth/api-keys')
      .set('Cookie', stranger.cookie)
      .expect(200);
    expect(other.body).toEqual([]);
  });

  it('refuses an expired key', async () => {
    const owner = await createCustomer(ctx, 'api-key-expired');
    const id = `ak_expired_${randomUUID().replace(/-/g, '')}`;
    const key = `cat_${id}_expiredsecret`;
    await createApiKeyRow(ctx, {
      userId: owner.user.id,
      id,
      hash: hashOf(key),
      expiresAt: new Date(Date.now() - 60_000),
    });

    await request(http(ctx.app))
      .get('/me')
      .set('Authorization', `Bearer ${key}`)
      .expect(401);
  });
});
