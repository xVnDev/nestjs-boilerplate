/**
 * @file Unit tests for token types.
 */

import { describe, expect, expectTypeOf, it } from 'vitest';
import type { IssuedTokens, TokenPayload } from './token.types.js';

describe('token types', () => {
  it('constructs token payloads and issued tokens', () => {
    const payload: TokenPayload = {
      sub: 'sub-1',
      userId: 'user-1',
      roles: ['user'],
    };
    const issued: IssuedTokens = {
      accessToken: 'access',
      refreshToken: 'refresh',
      expiresIn: 900,
      kid: 'kid-1',
    };

    expect(payload.userId).toBe('user-1');
    expect(issued.expiresIn).toBe(900);
    expectTypeOf(payload.sub).toBeString();
    expectTypeOf(issued.kid).toBeString();
  });
});
