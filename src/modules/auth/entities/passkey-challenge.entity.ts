import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity.js';

/**
 * A passkey challenge handed to a browser and not yet answered, keyed by the
 * SHA-256 of the challenge (base64url). It is consumed in one delete, so the
 * same answer cannot be replayed, and dropped once it expires.
 */
@Entity({ name: 'passkey_challenges' })
export class PasskeyChallengeEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Column({ type: 'varchar', length: 16 })
  type!: 'registration' | 'authentication';

  /** The user a registration is for, or an authentication was restricted to. */
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId!: string | null;

  /** For a registration: the user handle the new passkey is saved with. */
  @Column({ name: 'user_handle', type: 'varchar', length: 128, nullable: true })
  userHandle!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index('passkey_challenges_expires_at_idx')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;
}
