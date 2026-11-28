/**
 * @file Unit tests for the JWT strategy.
 */

import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy.js';

describe('JwtStrategy', () => {
  it('returns the principal for a valid token', async () => {
    const payload = {
      sub: 'sub-1',
      userId: 'user-1',
      email: 'user@example.com',
    };
    const tokenIssuer = { verify: vi.fn().mockResolvedValue(payload) };
    const strategy = new JwtStrategy(tokenIssuer as any);

    const principal = await strategy.validate('token-1');

    expect(tokenIssuer.verify).toHaveBeenCalledWith('token-1');
    expect(principal).toMatchObject({ userId: 'user-1', email: 'user@example.com' });
  });

  it('throws for an invalid token', async () => {
    const tokenIssuer = { verify: vi.fn().mockRejectedValue(new Error('bad')) };
    const strategy = new JwtStrategy(tokenIssuer as any);

    await expect(strategy.validate('bad-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
