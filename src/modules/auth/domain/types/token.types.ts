/**
 * @file Token domain types.
 */

export interface TokenPayload {
  readonly sub: string;
  readonly userId: string;
  readonly roles?: readonly string[];
  readonly iss?: string;
  readonly aud?: string;
  /**
   * Device id (`did`) binding the token to a registered device.
   * Optional for backwards compatibility; validated against the
   * device-token port when present. Legacy tokens without `did` are
   * accepted only during the migration grace window.
   */
  readonly did?: string;
  readonly [key: string]: unknown;
}

export interface IssuedTokens {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresIn: number;
  readonly kid: string;
}
