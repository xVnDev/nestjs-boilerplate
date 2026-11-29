/**
 * @file Typed result contract for the Login use case.
 */

import type { IssuedTokens } from '../../shared/ports/token-issuer.port.js';

export type LoginResult =
  | {
      kind: 'tokens';
      status: 'tokens';
      type: 'tokens';
      tokens: IssuedTokens;
      accessToken: string;
      refreshToken: string;
      expiresIn: number;
      kid?: string;
      user?: unknown;
    }
  | {
      kind: 'unverified';
      status: 'unverified';
      type: 'unverified';
      tokens: IssuedTokens;
      accessToken: string;
      refreshToken: string;
      expiresIn: number;
      kid?: string;
      user?: unknown;
    }
  | {
      kind: 'invalidCredentials';
      status: 'invalidCredentials';
      type: 'invalidCredentials';
    };
