/**
 * @file Recovery code port.
 */

export interface RecoveryCodePort {
  issue(userId: string, count?: number): Promise<string[]>;
  verify(code: string, userId: string): Promise<boolean>;
  consume(code: string, userId: string): Promise<boolean>;
  invalidate(userId: string): Promise<void>;
}

export const RECOVERY_CODE = Symbol.for('RECOVERY_CODE') as any;
