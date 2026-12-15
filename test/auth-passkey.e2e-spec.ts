import request from 'supertest';
import type { Response } from 'supertest';
import { passkeyConfig } from '../src/config/index.js';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { signUp } from './helpers/auth.js';
import { cookieOf, http, testEmail } from './helpers/http.js';
import {
  virtualAuthenticator,
  type VirtualAuthenticator,
} from './helpers/webauthn.js';

const enabled = isDbE2eEnabled();
const origin = new URL(passkeyConfig().origins[0] ?? 'http://localhost:3000')
  .origin;

describe.skipIf(!enabled)('Auth passkeys (e2e)', () => {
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

  /** WebAuthn binds sign-in challenges to the browser that asked for them. */
  const txCookieOf = (response: Response): string => {
    const cookie = response
      .get('Set-Cookie')
      ?.find((value) => value.startsWith('__Host-passkey_tx='));

    if (!cookie) {
      throw new Error('The passkey options set no transaction cookie');
    }

    return cookie.split(';')[0] ?? '';
  };

  async function registerPasskey(
    cookie: string,
  ): Promise<{ device: VirtualAuthenticator; rpId: string }> {
    const options = await request(http(ctx.app))
      .post('/auth/passkeys/registration/options')
      .set('Cookie', cookie)
      .expect(200);
    const body = options.body as {
      rp: { id: string };
      user: { id: string };
      challenge: string;
    };
    const device = virtualAuthenticator(body.user.id);

    const registered = await request(http(ctx.app))
      .post('/auth/passkeys/registration')
      .set('Cookie', cookie)
      .send(device.registration(body.challenge, body.rp.id, origin, 1))
      .expect(201);
    expect(registered.body.id).toBe(device.credentialId);

    return { device, rpId: body.rp.id };
  }

  it('registers a passkey, signs in with it, and removes it', async () => {
    const address = testEmail('passkey');
    const { cookie } = await signUp(ctx, address);
    const { device, rpId } = await registerPasskey(cookie);

    const listed = await request(http(ctx.app))
      .get('/auth/passkeys')
      .set('Cookie', cookie)
      .expect(200);
    expect(listed.body).toHaveLength(1);
    expect(listed.body[0]).toMatchObject({ id: device.credentialId });

    const options = await request(http(ctx.app))
      .post('/auth/passkeys/authentication/options')
      .expect(200);
    const signed = await request(http(ctx.app))
      .post('/auth/passkeys/authentication')
      .set('Cookie', txCookieOf(options))
      .send(
        device.assertion(
          (options.body as { challenge: string }).challenge,
          rpId,
          origin,
          2,
        ),
      )
      .expect(200);
    expect(signed.body).toMatchObject({ mfaRequired: false });

    const me = await request(http(ctx.app))
      .get('/me')
      .set('Cookie', cookieOf(signed))
      .expect(200);
    expect(me.body).toMatchObject({ email: address });

    const session = cookieOf(signed);
    await request(http(ctx.app))
      .delete(`/auth/passkeys/${device.credentialId}`)
      .set('Cookie', session)
      .expect(204);

    const after = await request(http(ctx.app))
      .get('/auth/passkeys')
      .set('Cookie', session)
      .expect(200);
    expect(after.body).toHaveLength(0);
  });

  it('refuses an assertion presented in another browser', async () => {
    const { cookie } = await signUp(ctx, testEmail('passkey-browser'));
    const { device, rpId } = await registerPasskey(cookie);

    const options = await request(http(ctx.app))
      .post('/auth/passkeys/authentication/options')
      .expect(200);
    const assertion = device.assertion(
      (options.body as { challenge: string }).challenge,
      rpId,
      origin,
      2,
    );

    await request(http(ctx.app))
      .post('/auth/passkeys/authentication')
      .send(assertion)
      .expect(401);

    // A browser binding refusal does not spend the challenge.
    await request(http(ctx.app))
      .post('/auth/passkeys/authentication')
      .set('Cookie', txCookieOf(options))
      .send(assertion)
      .expect(200);
  });
});
