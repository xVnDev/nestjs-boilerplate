import request from 'supertest';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { grantRoles } from './helpers/auth.js';
import {
  createAdmin,
  createCustomer,
  createStaff,
} from './helpers/factories.js';
import { http } from './helpers/http.js';

const enabled = isDbE2eEnabled();

describe.skipIf(!enabled)('Authorization (e2e)', () => {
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

  it('separates a missing session (401) from a denied role (403)', async () => {
    const customer = await createCustomer(ctx, 'authz-customer');
    const staff = await createStaff(ctx, 'authz-staff');
    const admin = await createAdmin(ctx, 'authz-admin');

    await request(http(ctx.app)).get('/users').expect(401);
    await request(http(ctx.app)).get('/me').expect(401);

    await request(http(ctx.app))
      .get('/users')
      .set('Cookie', customer.cookie)
      .expect(403);
    await request(http(ctx.app))
      .get(`/users/${customer.user.id}`)
      .set('Cookie', customer.cookie)
      .expect(200);
    await request(http(ctx.app))
      .get(`/users/${staff.user.id}`)
      .set('Cookie', customer.cookie)
      .expect(403);
    await request(http(ctx.app))
      .patch(`/users/${customer.user.id}/roles`)
      .set('Cookie', customer.cookie)
      .send({ roles: ['admin'] })
      .expect(403);

    await request(http(ctx.app))
      .get('/users')
      .set('Cookie', staff.cookie)
      .expect(200);
    await request(http(ctx.app))
      .get(`/users/${customer.user.id}`)
      .set('Cookie', staff.cookie)
      .expect(200);
    await request(http(ctx.app))
      .patch(`/users/${customer.user.id}/roles`)
      .set('Cookie', staff.cookie)
      .send({ roles: ['admin'] })
      .expect(403);

    await request(http(ctx.app))
      .get('/users')
      .set('Cookie', admin.cookie)
      .expect(200);
    const changed = await request(http(ctx.app))
      .patch(`/users/${customer.user.id}/roles`)
      .set('Cookie', admin.cookie)
      .send({ roles: ['staff'] })
      .expect(200);
    expect(changed.body.roles).toEqual(['staff']);
  });

  it('applies a role change to an already signed-in session', async () => {
    const admin = await createAdmin(ctx, 'authz-demote');
    const session = admin.cookie;

    await request(http(ctx.app))
      .get('/users')
      .set('Cookie', session)
      .expect(200);

    await grantRoles(ctx, admin.user.id, ['customer']);
    await request(http(ctx.app))
      .get('/me')
      .set('Cookie', session)
      .expect(200)
      .expect(({ body }) => expect(body.roles).toEqual(['customer']));
    await request(http(ctx.app))
      .get('/users')
      .set('Cookie', session)
      .expect(403);

    await grantRoles(ctx, admin.user.id, ['staff']);
    await request(http(ctx.app))
      .get('/users')
      .set('Cookie', session)
      .expect(200);
    await request(http(ctx.app))
      .patch(`/users/${admin.user.id}/roles`)
      .set('Cookie', session)
      .send({ roles: ['admin'] })
      .expect(403);
  });

  it('refuses a session whose account no longer exists', async () => {
    const user = await createCustomer(ctx, 'authz-deleted');

    await request(http(ctx.app))
      .get('/me')
      .set('Cookie', user.cookie)
      .expect(200);

    await ctx.dataSource.query('DELETE FROM "users" WHERE id = $1', [
      user.user.id,
    ]);

    await request(http(ctx.app))
      .get('/me')
      .set('Cookie', user.cookie)
      .expect(401);
    await request(http(ctx.app))
      .get('/users')
      .set('Cookie', user.cookie)
      .expect(401);
  });
});
