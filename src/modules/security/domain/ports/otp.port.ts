/**
 * @file OTP port.
 */

import { OtpPurpose } from '../value-objects/otp-challenge.vo.js';

export interface OtpPort {
  issue(subject: string, purpose: OtpPurpose): Promise<string>;
  verify(code: string, subject: string, purpose: OtpPurpose): Promise<boolean>;
  invalidate(subject: string, purpose: OtpPurpose): Promise<void>;
}

export const OTP = Symbol.for('OTP') as any;
