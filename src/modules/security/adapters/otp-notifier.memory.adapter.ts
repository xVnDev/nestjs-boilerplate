/**
 * @file In-memory OTP notifier adapter.
 */

import type { OtpNotifierPort } from '../domain/ports/otp-notifier.port.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

export interface OtpNotification {
  destination: string;
  code: string;
  purpose: OtpPurpose;
}

export class OtpNotifierMemoryAdapter implements OtpNotifierPort {
  public readonly sent: OtpNotification[] = [];

  public async send(
    destination: string,
    code: string,
    purpose: OtpPurpose,
  ): Promise<void> {
    this.sent.push({ destination, code, purpose });
  }
}

export const MemoryOtpNotifierAdapter = OtpNotifierMemoryAdapter;
