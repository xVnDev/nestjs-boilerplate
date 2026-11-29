import { describe, expect, it, vi } from 'vitest';
import { OAuth2CallbackController } from './oauth2-callback.controller.js';

describe('OAuth2CallbackController', () => {
  it('calls use case and issuer once', async () => {
    const user = { id: 'u1', sub: 'g:1', email: 'a@b.com', roles: ['user'] } as any;
    const linkOrCreate = { execute: vi.fn().mockResolvedValue(user) } as any;
    const issuer = { issue: vi.fn().mockResolvedValue({ accessToken: 't' }) } as any;
    const controller = new OAuth2CallbackController(linkOrCreate, issuer);
    const result = await controller.callback({ user: { sub: 'g:1' } as any });
    expect(linkOrCreate.execute).toHaveBeenCalledTimes(1);
    expect(issuer.issue).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ accessToken: 't' });
  });
});
