/**
 * @file User ORM entity.
 */

import { Column, Entity, Index } from 'typeorm';
import { SoftDeleteEntity } from '../../../shared/infrastructure/persistence/soft-delete.entity.js';
import { EncryptedColumnTransformer } from '../../../../common/crypto/encrypted-column.transformer.js';

@Entity('users')
export class UserOrmEntity extends SoftDeleteEntity {
  @Column({ type: 'varchar', length: 255, unique: true })
  sub!: string;

  @Column({
    type: 'text',
    transformer: new EncryptedColumnTransformer(),
  })
  email!: string;

  @Index('UQ_users_email_blind_index', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  emailBlindIndex!: string;

  @Column({ type: 'varchar', nullable: true })
  passwordHash!: string | null;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;

  @Column({ type: 'boolean', default: true })
  emailVerified!: boolean;

  @Column({ type: 'int', default: 0 })
  failedLoginAttempts!: number;

  @Column({ type: 'varchar', length: 16, nullable: true })
  lockoutLevel!: 'temporary' | 'permanent' | null;

  @Column({ type: 'timestamp', nullable: true })
  lockedUntil!: Date | null;

  @Column({ type: 'int', default: 0 })
  temporaryLockCount!: number;
}
