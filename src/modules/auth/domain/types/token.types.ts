/**
 * @file Token domain types.
 */

export interface TokenPayload {
  readonly sub: string;
  readonly userId: string;
  readonly roles?: readonly string[];
  readonly iss?: string;
  readonly aud?: string;
  readonly [key: string]: unknown;
}

export interface IssuedTokens {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresIn: number;
  readonly kid: string;
}
