import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A failed MFA verification attempt. Rows are counted inside the lockout
 * window to rate-limit guesses; they are cleared on successful verification.
 */
@Entity({ name: 'mfa_failures' })
@Index('mfa_failures_user_id_failed_at_idx', ['userId', 'failedAt'])
@Index('mfa_failures_failed_at_idx', ['failedAt'])
export class MfaFailureEntity {
  @PrimaryGeneratedColumn('identity', {
    type: 'integer',
    generatedIdentity: 'ALWAYS',
  })
  id!: number;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'failed_at', type: 'timestamptz' })
  failedAt!: Date;
}
