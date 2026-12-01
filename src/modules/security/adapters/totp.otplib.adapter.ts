/**
 * @file Real TOTP adapter backed by otplib.
 */

import {
  generateSecret as otplibGenerateSecret,
  generateURI,
  verify as otplibVerify,
} from 'otplib';
import type { TotpPort } from '../domain/ports/totp.port.js';

export class TotpOtplibAdapter implements TotpPort {
  public readonly window: number;

  public constructor(window: number = 1) {
    this.window = window;
  }

  public generateSecret(): string {
    return otplibGenerateSecret();
  }

  public buildUri(params: {
    issuer: string;
    label: string;
    secret: string;
  }): string {
    return generateURI({
      issuer: params.issuer,
      label: params.label,
      secret: params.secret,
    });
  }

  public async verify(
    token: string,
    secret: string,
    options?: { window?: number; epoch?: number },
  ): Promise<boolean> {
    try {
      const window = options?.window ?? this.window;
      const result = await otplibVerify({
        token: String(token ?? ''),
        secret,
        epochTolerance: window * 30,
        ...(options?.epoch !== undefined ? { epoch: options.epoch } : {}),
      });
      return Boolean(result?.valid);
    } catch {
      return false;
    }
  }
}

export const OtplibTotpAdapter = TotpOtplibAdapter;
