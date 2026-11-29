/**
 * @file Password policy port.
 */

export type PasswordPolicyReason =
  | 'too-short'
  | 'breached'
  | 'common'
  | 'unavailable';

export interface PasswordPolicyResult {
  ok: boolean;
  allowed: boolean;
  passed: boolean;
  reasons: PasswordPolicyReason[];
}

export interface PasswordPolicyPort {
  check(password: string): Promise<PasswordPolicyResult>;
}

export const PASSWORD_POLICY = Symbol.for('PASSWORD_POLICY') as any;