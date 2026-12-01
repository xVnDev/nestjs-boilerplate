/**
 * @file TOTP port.
 */

export interface TotpVerifyOptions {
  /** Number of 30-second steps of tolerance (default: adapter window). */
  window?: number;
  /** Override "now" in seconds (mainly for tests). */
  epoch?: number;
}

export interface TotpPort {
  /** Generates a new Base32-encoded shared secret. */
  generateSecret(): string;
  /** Builds an otpauth:// URI for QR-code enrollment. */
  buildUri(params: { issuer: string; label: string; secret: string }): string;
  /** Verifies a TOTP code against a secret. */
  verify(
    token: string,
    secret: string,
    options?: TotpVerifyOptions,
  ): Promise<boolean>;
  /** Configurable tolerance window (in 30-second steps). */
  readonly window: number;
}

/** DI token for the TOTP port. */
export const TOTP = Symbol.for('TOTP') as any;
