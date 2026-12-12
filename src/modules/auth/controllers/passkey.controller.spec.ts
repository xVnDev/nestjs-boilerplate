import type { PasskeyService } from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { PasskeyController } from './passkey.controller.js';

const user = { id: 'user', email: 'ada@example.com' } as User;

const createController = () => {
  const passkeyService = {
    registrationOptions: vi.fn(),
    verifyRegistration: vi.fn(),
    listPasskeys: vi.fn(),
    removePasskey: vi.fn(),
    authenticationOptions: vi.fn(),
    authenticate: vi.fn(),
  };
  const controller = new PasskeyController(
    passkeyService as unknown as PasskeyService,
  );

  return { controller, passkeyService };
};

const registration = {
  id: 'credential',
  rawId: 'credential',
  type: 'public-key' as const,
  response: {
    clientDataJSON: 'client-data',
    attestationObject: 'attestation',
    transports: ['internal'],
  },
};

const authentication = {
  id: 'credential',
  rawId: 'credential',
  type: 'public-key' as const,
  response: {
    clientDataJSON: 'client-data',
    authenticatorData: 'authenticator-data',
    signature: 'signature',
    userHandle: 'handle',
  },
};

describe('PasskeyController', () => {
  it('makes registration options for the signed-in customer', async () => {
    const { controller, passkeyService } = createController();
    const options = { challenge: 'challenge' };
    passkeyService.registrationOptions.mockResolvedValue(options);

    await expect(controller.registrationOptions(user)).resolves.toBe(options);
    expect(passkeyService.registrationOptions).toHaveBeenCalledWith({
      id: 'user',
      name: 'ada@example.com',
    });
  });

  it('verifies and saves a passkey', async () => {
    const { controller, passkeyService } = createController();
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    passkeyService.verifyRegistration.mockResolvedValue({
      id: 'credential',
      createdAt,
    });

    await expect(controller.register(user, registration)).resolves.toEqual({
      id: 'credential',
      createdAt,
    });
    expect(passkeyService.verifyRegistration).toHaveBeenCalledWith(
      'user',
      registration,
    );
  });

  it("lists the customer's passkeys without their keys", async () => {
    const { controller, passkeyService } = createController();
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    passkeyService.listPasskeys.mockResolvedValue([
      {
        id: 'credential',
        userId: 'user',
        userHandle: 'handle',
        publicKey: 'public-key',
        algorithm: 'ES256',
        counter: 0,
        createdAt,
      },
    ]);

    await expect(controller.list(user)).resolves.toEqual([
      { id: 'credential', createdAt, lastUsedAt: undefined },
    ]);
  });

  it('removes a passkey of the customer', async () => {
    const { controller, passkeyService } = createController();

    await controller.remove(user, 'credential');

    expect(passkeyService.removePasskey).toHaveBeenCalledWith(
      'user',
      'credential',
    );
  });

  it('makes sign-in options for any browser', async () => {
    const { controller, passkeyService } = createController();
    const options = { challenge: 'challenge' };
    passkeyService.authenticationOptions.mockResolvedValue(options);

    await expect(controller.authenticationOptions()).resolves.toBe(options);
  });

  it('signs the browser in and reports whether MFA is still pending', async () => {
    const { controller, passkeyService } = createController();
    passkeyService.authenticate.mockResolvedValue({
      session: { mfa: 'pending' },
    });

    await expect(controller.authenticate(authentication)).resolves.toEqual({
      mfaRequired: true,
    });

    passkeyService.authenticate.mockResolvedValue({
      session: { mfa: 'verified' },
    });

    await expect(controller.authenticate(authentication)).resolves.toEqual({
      mfaRequired: false,
    });
  });

  it('answers a refused passkey with a 401', async () => {
    const { controller, passkeyService } = createController();
    passkeyService.authenticate.mockResolvedValue(null);

    await expect(controller.authenticate(authentication)).rejects.toMatchObject(
      { status: 401 },
    );
  });
});
