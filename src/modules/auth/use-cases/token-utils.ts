/**
 * @file Shared token helpers used by auth use cases.
 */

import { createHash } from 'node:crypto';
import type { IssuedTokens } from '../domain/types/token.types.js';

/* v8 ignore next 9 */
export function extractKid(token: string): string {
  try {
    if (token.includes('.')) {
      return (
        JSON.parse(
          Buffer.from(token.split('.')[0], 'base64url').toString('utf8'),
        ).kid ?? ''
      );
    }
    return (
      JSON.parse(Buffer.from(token, 'base64url').toString('utf8')).kid ?? ''
    );
  } catch {
    return '';
  }
}

export function extractExpiresIn(token: string): number {
  try {
    if (token.includes('.')) {
      const payload = JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString('utf8'),
      );
      if (typeof payload.exp === 'number' && typeof payload.iat === 'number') {
        return payload.exp - payload.iat;
      }
      if (typeof payload.exp === 'number') {
        return Math.max(0, payload.exp - Math.floor(Date.now() / 1000));
      }
    } else {
      const parsed = JSON.parse(
        Buffer.from(token, 'base64url').toString('utf8'),
      );
      if (typeof parsed.exp === 'number' && typeof parsed.iat === 'number') {
        return Math.floor((parsed.exp - parsed.iat) / 1000);
      }
    }
  } catch {
    return 0;
  }
  return 0;
}

export function defaultHashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function buildIssuedTokens(
  accessToken: string,
  refreshToken: string,
): IssuedTokens {
  return {
    accessToken,
    refreshToken,
    expiresIn: extractExpiresIn(accessToken),
    kid: extractKid(accessToken),
  };
}
