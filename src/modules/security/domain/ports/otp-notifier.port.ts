/**
 * @file OTP notifier port.
 */

import { OtpPurpose } from '../value-objects/otp-challenge.vo.js';

export interface OtpNotifierPort {
  send(destination: string, code: string, purpose: OtpPurpose): Promise<void>;
}

export const OTP_NOTIFIER = Symbol.for('OTP_NOTIFIER') as any;
