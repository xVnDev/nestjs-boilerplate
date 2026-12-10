import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A signed-in browser or client. `id` is the SHA-256 of the cookie token; the
 * token itself is never stored.
 */
@Entity({ name: 'sessions' })
export class SessionEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Index('sessions_user_id_idx')
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** Absolute expiry: activity never extends a session past this. */
  @Index('sessions_expires_at_idx')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  /** Last activity, for the idle (sliding) timeout. */
  @Column({ name: 'last_active_at', type: 'timestamptz' })
  lastActiveAt!: Date;

  @Column({ type: 'varchar', length: 16, nullable: true })
  mfa!: 'pending' | 'verified' | null;

  /** User agent, IP address, device name, for "your sessions" pages. */
  @Column({ type: 'jsonb', nullable: true })
  metadata!: Record<string, unknown> | null;
}
