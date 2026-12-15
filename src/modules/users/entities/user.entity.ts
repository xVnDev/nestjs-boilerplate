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
@Index('users_created_at_id_idx', ['createdAt', 'id'])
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
   * resolved to. The backfill gives old rows `en`, but the column stays
   * nullable until a later release can tighten it, so readers still fall
   * back to the default locale.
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

  /** When the account last proved its password, for `touchLastLogin`. */
  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt!: Date | null;

  /**
   * When the account was disabled, or `NULL` while it may sign in. Disabling
   * keeps the row, its history and its audit trail.
   */
  @Column({ name: 'disabled_at', type: 'timestamptz', nullable: true })
  disabledAt!: Date | null;

  /**
   * When the address was proved. The boolean stays for reads that only care
   * whether it is verified; this column orders the event and survives a
   * change of address going back to unverified.
   */
  @Column({ name: 'email_verified_at', type: 'timestamptz', nullable: true })
  emailVerifiedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at', nullable: true })
  deletedAt?: Date | null;
}
