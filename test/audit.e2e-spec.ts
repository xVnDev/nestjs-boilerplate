import { EventEmitter2 } from '@nestjs/event-emitter';
import request from 'supertest';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { DEFAULT_PASSWORD, NEW_PASSWORD, signIn } from './helpers/auth.js';
import { createCustomer } from './helpers/factories.js';
import { http } from './helpers/http.js';
import {
  emitSecurityEvent,
  SecurityEventType,
} from '../src/modules/auth/events/security-events.js';
import { redacted } from '../src/modules/auth/services/security-events.service.js';

const enabled = isDbE2eEnabled();

interface AuditRow {
  id: string;
  user_id: string | null;
  type: string;
  ip: string | null;
  metadata: Record<string, unknown> | null;
}

describe.skipIf(!enabled)('Security audit trail (e2e)', () => {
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

  /** The listener writes asynchronously, so poll until the rows appear. */
  async function waitForEvents(
    userId: string,
    count: number,
  ): Promise<AuditRow[]> {
    const deadline = Date.now() + 5_000;

    while (Date.now() < deadline) {
      const rows = await ctx.dataSource.query<AuditRow[]>(
        'SELECT id, user_id, type, ip, metadata FROM security_events WHERE user_id = $1 ORDER BY created_at ASC, id ASC',
        [userId],
      );

      if (rows.length >= count) {
        return rows;
      }

      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    throw new Error(`Fewer than ${count} audit rows were recorded`);
  }

  it('records a failed and a successful sign-in in order', async () => {
    const customer = await createCustomer(ctx, 'audit-signin');

    await request(http(ctx.app))
      .post('/auth/sign-in')
      .send({ email: customer.email, password: 'wrong password' })
      .expect(401);
    await signIn(ctx, customer.email);

    const rows = await waitForEvents(customer.user.id, 2);
    expect(rows.map((row) => row.type)).toEqual([
      SecurityEventType.signInFailed,
      SecurityEventType.signInSucceeded,
    ]);
    expect(rows[0]).toMatchObject({
      user_id: customer.user.id,
      metadata: expect.objectContaining({ reason: 'invalid_credentials' }),
    });
  });

  it('records sign-out, API-key creation and revocation', async () => {
    const customer = await createCustomer(ctx, 'audit-keys');

    const created = await request(http(ctx.app))
      .post('/auth/api-keys')
      .set('Cookie', customer.cookie)
      .send({ name: 'deploy' })
      .expect(201);
    const key = created.body.key as string;

    await request(http(ctx.app))
      .delete(`/auth/api-keys/${created.body.id}`)
      .set('Cookie', customer.cookie)
      .expect(204);
    await request(http(ctx.app))
      .post('/auth/sign-out')
      .set('Cookie', customer.cookie)
      .expect(204);

    const rows = await waitForEvents(customer.user.id, 3);
    expect(rows.map((row) => row.type)).toEqual([
      SecurityEventType.apiKeyCreated,
      SecurityEventType.apiKeyRevoked,
      SecurityEventType.signOut,
    ]);
    expect(JSON.stringify(rows)).not.toContain(key);
  });

  it('records a password change without storing either password', async () => {
    const customer = await createCustomer(ctx, 'audit-password');

    await request(http(ctx.app))
      .post('/auth/password/change')
      .set('Cookie', customer.cookie)
      .send({
        currentPassword: DEFAULT_PASSWORD,
        newPassword: NEW_PASSWORD,
      })
      .expect(204);

    const rows = await waitForEvents(customer.user.id, 1);
    expect(rows.map((row) => row.type)).toContain(
      SecurityEventType.passwordChanged,
    );
    const stored = JSON.stringify(rows);
    expect(stored).not.toContain(DEFAULT_PASSWORD);
    expect(stored).not.toContain(NEW_PASSWORD);
  });

  it('redacts credentials nested in event metadata before they are stored', async () => {
    const customer = await createCustomer(ctx, 'audit-redaction');

    emitSecurityEvent(ctx.app.get(EventEmitter2), {
      type: SecurityEventType.signInFailed,
      userId: customer.user.id,
      metadata: {
        password: DEFAULT_PASSWORD,
        token: 'a-token',
        nested: { api_key: 'cat_secret' },
        reason: 'invalid_credentials',
      },
    });

    const [row] = await waitForEvents(customer.user.id, 1);
    expect(row?.metadata).toMatchObject({
      password: redacted,
      token: redacted,
      nested: { api_key: redacted },
      reason: 'invalid_credentials',
    });
  });
});
