/**
 * @file Shared helpers for OTP adapters.
 */

import { createHash, randomInt } from 'node:crypto';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

export function hashOtpSubject(subject: string, purpose: OtpPurpose): string {
  return createHash('sha256')
    .update(`${String(subject).trim().toLowerCase()}:${purpose}`)
    .digest('hex');
}

export function hashOtpCode(code: string): string {
  return createHash('sha256').update(String(code)).digest('hex');
}

export function generateOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}
