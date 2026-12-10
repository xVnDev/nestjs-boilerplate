import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

/** The roles a user can hold. Policies read them to make decisions. */
export type Role = 'customer' | 'staff' | 'admin';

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

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  passwordHash!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @DeleteDateColumn({ name: 'deleted_at', nullable: true })
  deletedAt?: Date | null;
}
