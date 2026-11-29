import { describe, it, expect, vi } from 'vitest';
import request from 'supertest';
import { createAuthE2EHarness } from './auth-e2e.harness.js';

describe('Auth self-service flows (happy path)', () => {
  it('chains register, login, recovery, reset, change and re-login', async () => {
    const harness = await createAuthE2EHarness({ seed: 11 });
    const { app, faker } = harness;

    const email = faker.internet.email().toLowerCase();
    const password = 'Password123!';

    // register
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password })
      .expect(201);

    // verify the user (admin-ish direct repo update)
    await harness.verifyUser(email);

    // login (verified)
    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    const accessToken = loginRes.body.accessToken as string;
    expect(accessToken).toBeTruthy();

    // unverified user triggers verification mail
    const unverified = await harness.seedUser({ emailVerified: false });
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: unverified.email, password: unverified.password })
      .expect(202);
    expect(harness.queue.enqueue).toHaveBeenCalled();

    // forgot password
    const enqueueSpy = vi.spyOn(harness.queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);
    const resetCall = enqueueSpy.mock.calls.find(
      (c: any) => c[0] === 'mail' && (c[1] as any)?.token,
    );
    const resetToken = (resetCall?.[1] as any)?.token as string;
    enqueueSpy.mockRestore();
    expect(resetToken).toBeTruthy();

    // reset password
    await request(app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token: resetToken, newPassword: 'ResetPassword123!' })
      .expect(200);

    // old access token rejected
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({})
      .expect(401);

    // login with reset password
    const resetLogin = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'ResetPassword123!' })
      .expect(200);
    const access2 = resetLogin.body.accessToken as string;

    // change password
    await request(app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${access2}`)
      .send({
        currentPassword: 'ResetPassword123!',
        newPassword: 'ChangedPassword123!',
      })
      .expect(200);

    // login with changed password
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'ChangedPassword123!' })
      .expect(200);

    await harness.close();
  });
});
