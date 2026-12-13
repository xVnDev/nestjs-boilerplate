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
 * An API key a customer issued for a script or a partner: its id, which the
 * key's bearer token names, and the SHA-256 of the secret. The key itself is
 * shown once and never stored, and deleting the row revokes it from the next
 * request on.
 */
@Entity({ name: 'api_keys' })
@Index('api_keys_user_id_idx', ['userId'])
export class ApiKeyEntity {
  /** The public 16 hex characters between the prefix and the secret. */
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  /** SHA-256 of the whole key, base64url. */
  @Column({ type: 'text' })
  hash!: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** Refused from this moment on. */
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;
}
