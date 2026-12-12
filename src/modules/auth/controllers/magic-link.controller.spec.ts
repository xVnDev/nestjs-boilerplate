import { UnauthorizedException, BadRequestException } from '@nestjs/common';
import { MagicLinkController } from './magic-link.controller.js';

const make = () => {
  const magicLinks = {
    create: vi.fn(),
    consume: vi.fn(),
    consumeCode: vi.fn(),
    exchangeCode: vi.fn(),
    handOff: vi.fn(),
  };
  const handoffs = { exchange: vi.fn() };
  const controller = new MagicLinkController(
    magicLinks as never,
    handoffs as never,
  );
  return { controller, magicLinks, handoffs };
};

describe('MagicLinkController', () => {
  it('requests a magic link', async () => {
    const { controller, magicLinks } = make();
    magicLinks.create.mockResolvedValue({ expiresAt: new Date() });
    await expect(
      controller.request({ email: 'a@b.com' } as any),
    ).resolves.toEqual({ ok: true });
    expect(magicLinks.create).toHaveBeenCalledWith('a@b.com', {
      redirectTo: undefined,
      handoff: undefined,
    });
  });

  it('consumes a magic link token', async () => {
    const { controller, magicLinks } = make();
    magicLinks.consume.mockResolvedValue({
      session: { mfa: undefined },
      redirectTo: '/ok',
    });
    await expect(
      controller.consume({ token: 't' } as any, {} as any),
    ).resolves.toEqual({ ok: true, redirectTo: '/ok', mfaRequired: undefined });
  });

  it('rejects invalid magic link token', async () => {
    const { controller, magicLinks } = make();
    magicLinks.consume.mockResolvedValue(null);
    await expect(
      controller.consume({ token: 't' } as any, {} as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('signs in with an emailed code', async () => {
    const { controller, magicLinks } = make();
    magicLinks.consumeCode.mockResolvedValue({ session: { mfa: 'pending' } });
    await expect(
      controller.consumeCode(
        { email: 'a@b.com', code: '123456' } as any,
        {} as any,
      ),
    ).resolves.toEqual({ ok: true, mfaRequired: true });
    expect(magicLinks.consumeCode).toHaveBeenCalledWith('a@b.com', '123456', {
      request: {},
    });
  });

  it('rejects an invalid code', async () => {
    const { controller, magicLinks } = make();
    magicLinks.consumeCode.mockResolvedValue(null);
    await expect(
      controller.consumeCode(
        { email: 'a@b.com', code: '123456' } as any,
        {} as any,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('exchanges a code for tokens', async () => {
    const { controller, magicLinks } = make();
    magicLinks.exchangeCode.mockResolvedValue({
      accessToken: 'a',
      refreshToken: 'r',
      expiresIn: 900,
    });
    await expect(
      controller.exchangeCode(
        { email: 'a@b.com', code: '123456' } as any,
        {} as any,
      ),
    ).resolves.toMatchObject({ accessToken: 'a' });
  });

  it('rejects an unknown or expired code', async () => {
    const { controller, magicLinks } = make();
    magicLinks.exchangeCode.mockResolvedValue(null);
    await expect(
      controller.exchangeCode(
        { email: 'a@b.com', code: '123456' } as any,
        {} as any,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('exchanges code for tokens and maps mfa_required', async () => {
    const { controller, magicLinks } = make();
    magicLinks.exchangeCode.mockRejectedValue({ code: 'mfa_required' });
    await expect(
      controller.exchangeCode(
        { email: 'a@b.com', code: '123456' } as any,
        {} as any,
      ),
    ).resolves.toEqual({
      mfaRequired: true,
      methods: ['totp', 'recovery-code'],
    });
  });

  it('reraises other code exchange errors', async () => {
    const { controller, magicLinks } = make();
    magicLinks.exchangeCode.mockRejectedValue({ code: 'unknown' });
    await expect(
      controller.exchangeCode(
        { email: 'a@b.com', code: '123456' } as any,
        {} as any,
      ),
    ).rejects.toEqual({ code: 'unknown' });
  });

  it('returns handoff redirect', async () => {
    const { controller, magicLinks } = make();
    magicLinks.handOff.mockResolvedValue({ redirectUri: 'myapp://cb?code=x' });
    await expect(
      controller.handOff({
        token: 't',
        redirectUri: 'myapp://cb',
        codeChallenge: 'abc',
      } as any),
    ).resolves.toEqual({ redirectUri: 'myapp://cb?code=x' });
  });

  it('rejects an invalid handoff link', async () => {
    const { controller, magicLinks } = make();
    magicLinks.handOff.mockResolvedValue(null);
    await expect(
      controller.handOff({
        token: 't',
        redirectUri: 'myapp://cb',
        codeChallenge: 'abc',
      } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('exchanges handoff code', async () => {
    const { controller, handoffs } = make();
    handoffs.exchange.mockResolvedValue({
      accessToken: 'a',
      refreshToken: 'r',
      expiresIn: 900,
    });
    await expect(
      controller.exchangeHandoff({ code: 'c', codeVerifier: 'v' } as any),
    ).resolves.toMatchObject({ accessToken: 'a' });
  });

  it('maps mfa_required from the handoff exchange', async () => {
    const { controller, handoffs } = make();
    handoffs.exchange.mockRejectedValue({ code: 'mfa_required' });
    await expect(
      controller.exchangeHandoff({ code: 'c', codeVerifier: 'v' } as any),
    ).resolves.toEqual({
      mfaRequired: true,
      methods: ['totp', 'recovery-code'],
    });
  });

  it('reraises other handoff exchange errors', async () => {
    const { controller, handoffs } = make();
    handoffs.exchange.mockRejectedValue({ code: 'unknown' });
    await expect(
      controller.exchangeHandoff({ code: 'c', codeVerifier: 'v' } as any),
    ).rejects.toEqual({ code: 'unknown' });
  });

  it('rejects an unknown or expired handoff code', async () => {
    const { controller, handoffs } = make();
    handoffs.exchange.mockResolvedValue(null);
    await expect(
      controller.exchangeHandoff({ code: 'c', codeVerifier: 'v' } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects handoff exchange when not configured', async () => {
    const magicLinks = {
      create: vi.fn(),
      consume: vi.fn(),
      consumeCode: vi.fn(),
      exchangeCode: vi.fn(),
      handOff: vi.fn(),
    };
    const controller = new MagicLinkController(
      magicLinks as never,
      undefined as any,
    );
    await expect(
      controller.exchangeHandoff({ code: 'c', codeVerifier: 'v' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
