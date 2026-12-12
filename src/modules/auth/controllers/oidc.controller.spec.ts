import type { OidcService } from '@nestjs/authentication';
import { OidcController } from './oidc.controller.js';

const createController = () => {
  const oidcService = { start: vi.fn(), finish: vi.fn() };
  const controller = new OidcController(oidcService as unknown as OidcService);

  return { controller, oidcService };
};

describe('OidcController', () => {
  it('starts a sign-in and asks for the redirect to the provider', async () => {
    const { controller, oidcService } = createController();
    const redirect = {
      url: 'https://accounts.google.com/authorize',
      cookies: ['__Host-oidc_tx=secret; Path=/; Secure; HttpOnly'],
    };
    oidcService.start.mockResolvedValue(redirect);

    await expect(
      controller.login('google', '/orders', 'true'),
    ).resolves.toEqual(redirect);
    expect(oidcService.start).toHaveBeenCalledWith('google', {
      redirectTo: '/orders',
      link: true,
    });
  });

  it('starts a sign-in without a return path or link flag', async () => {
    const { controller, oidcService } = createController();
    oidcService.start.mockResolvedValue({ url: '/', cookies: [] });

    await controller.login('google');

    expect(oidcService.start).toHaveBeenCalledWith('google', {
      redirectTo: undefined,
      link: false,
    });
  });

  it('finishes the login the provider sent the browser back from', async () => {
    const { controller, oidcService } = createController();
    const query = { code: 'code', state: 'state' };
    oidcService.finish.mockResolvedValue({ url: '/orders', cookies: [] });

    await expect(controller.callback('google', query)).resolves.toEqual({
      url: '/orders',
      cookies: [],
    });
    expect(oidcService.finish).toHaveBeenCalledWith('google', query);
  });
});
