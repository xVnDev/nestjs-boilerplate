import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Role } from '../users.types.js';

/**
 * An account. The password hash lives here but never travels through the
 * `User` the app passes around: repositories select it only when they verify
 * or reset a password.
 */
@Entity({ name: 'users' })
export class UserEntity {
  @PrimaryColumn({
    type: 'uuid',
    default: () => 'uuidv7()',
  })
  id!: string;

  /** Stored trimmed, in Unicode NFC and lowercased. */
  @Index('users_email_key', { unique: true, where: '"deleted_at" IS NULL' })
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified!: boolean;

  @Column({ type: 'text', array: true, default: ['customer'] })
  roles!: Role[];

  /**
   * The language the account reads. A sign-up stores the locale the request
   * resolved to; rows written before the column existed stay `NULL` until
   * Phase 5 backfills them, so readers fall back to the default locale.
   */
  @Column({ type: 'varchar', length: 16, nullable: true })
  locale!: string | null;

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    nullable: true,
    select: false,
  })
  passwordHash!: string | null;

  /**
   * When the password last changed, for a reset or a signed-in change. A
   * rehash during sign-in does not move it. Phase 5 compares it with a token's
   * issue time to retire tokens minted before the change.
   */
  @Column({
    name: 'password_changed_at',
    type: 'timestamptz',
    nullable: true,
  })
  passwordChangedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at', nullable: true })
  deletedAt?: Date | null;
}
