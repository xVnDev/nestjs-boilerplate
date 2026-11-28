/**
 * @file Token issuance and verification port.
 */

import type {
  IssuedTokens,
  TokenPayload,
} from '../../auth/domain/types/token.types.js';

export type Claims = TokenPayload;

export interface TokenIssuer {
  issueAccessToken(payload: TokenPayload): Promise<string>;
  issueRefreshToken(payload: TokenPayload): Promise<string>;
  verify(token: string): Promise<TokenPayload>;
}

export type TokenIssuerPort = TokenIssuer;
export type TokenClaims = TokenPayload;
export type { IssuedTokens, TokenPayload };
