/**
 * @file TOTP secret store port.
 */

import type { TotpEnrollment } from '../entities/totp-enrollment.entity.js';

export interface TotpSecretStorePort {
  save(enrollment: TotpEnrollment): Promise<void>;
  findByUser(userId: string): Promise<TotpEnrollment | null>;
  delete(userId: string): Promise<void>;
}

export const TOTP_SECRET_STORE = Symbol.for('TOTP_SECRET_STORE') as any;
