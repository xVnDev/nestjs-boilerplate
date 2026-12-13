import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

/**
 * One security-relevant thing that happened: a sign-in, a password change, a
 * new API key. `user_id` is nullable because a failed sign-in for an address
 * with no account names none, and the row outlives a deleted account.
 *
 * The table is append-only for the app. `metadata` holds the details of the
 * event and never a password, a token or a hash.
 */
@Entity({ name: 'security_events' })
@Index('security_events_user_id_created_at_idx', ['userId', 'createdAt'])
@Index('security_events_created_at_idx', ['createdAt'])
export class SecurityEventEntity {
  @PrimaryColumn({ type: 'uuid', default: () => 'uuidv7()' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId!: string | null;

  /** Stable event name, such as `auth.sign_in.succeeded`. */
  @Column({ type: 'text' })
  type!: string;

  @Column({ type: 'inet', nullable: true })
  ip!: string | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null;

  /** Event details, without credentials or secrets. */
  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
