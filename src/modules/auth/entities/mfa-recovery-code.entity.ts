import { Entity, PrimaryColumn } from 'typeorm';

/**
 * A single-use recovery code hash for a user. Plaintext codes are never
 * stored; the package hashes them before calling the store.
 */
@Entity('mfa_recovery_codes')
export class MfaRecoveryCodeEntity {
  @PrimaryColumn({ type: 'text', name: 'user_id' })
  userId: string;

  @PrimaryColumn({ type: 'text', name: 'code_hash' })
  codeHash: string;
}
