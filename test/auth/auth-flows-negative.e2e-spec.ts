import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createAuthE2EHarness } from './auth-e2e.harness.js';
import { PASSWORD_RESET_TOKEN } from '../../src/modules/shared/ports/tokens.js';

describe('Auth self-service flows (negative)', () => {
  it('covers failure paths and mail side effects', async () => {
    const harness = await createAuthE2EHarness({ seed: 21 });
    const { app, faker } = harness;

    const email = faker.internet.email().toLowerCase();
    const password = 'Password123!';

    // duplicate registration
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password })
      .expect(201);
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password })
      .expect(409);

    // unverified login returns 202 + one verification mail job
    await harness.verifyUser(email).then(async (u: any) => {
      // make unverified again
      u.emailVerified = false;
      await harness.users.save(u);
    });
    const q1 = vi.spyOn(harness.queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(202);
    const verificationJobs = q1.mock.calls.filter((c: any) => c[0] === 'mail');
    expect(verificationJobs.length).toBe(1);
    q1.mockRestore();

    // verify again for subsequent tests
    await harness.verifyUser(email);

    // invalid credentials no enumeration
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'WrongPassword123!' });
    expect([400, 401]).toContain(res.status);

    // unknown email forgot-password returns 202 with zero mail jobs
    const q2 = vi.spyOn(harness.queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'nobody@example.com' })
      .expect(202);
    const unknownJobs = q2.mock.calls.filter((c: any) => c[0] === 'mail');
    expect(unknownJobs.length).toBe(0);
    q2.mockRestore();

    // expired reset token
    const user = await harness.users.findByEmail(email);
    const resetPort = harness.app.get(PASSWORD_RESET_TOKEN) as any;
    const t = await resetPort.issue(user.id, 0);
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token: t, newPassword: 'AnotherPassword123!' })
      .expect(400);

    // replayed reset token
    const q3 = vi.spyOn(harness.queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);
    const call = q3.mock.calls.find((c: any) => c[0] === 'mail');
    const token = (call?.[1] as any)?.token as string;
    q3.mockRestore();
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: 'AnotherPassword123!' })
      .expect(200);
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword: 'YetAnother123!' })
      .expect(400);

    // change password wrong current password
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'AnotherPassword123!' })
      .expect(200);
    const accessToken = loginRes.body.accessToken as string;
    const cp = await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        currentPassword: 'WrongPassword123!',
        newPassword: 'NewPassword123!',
      });
    expect([400, 401]).toContain(cp.status);

    await harness.close();
  });
});
