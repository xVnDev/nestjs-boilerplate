import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity.js';
import type { ApiKeyScope } from '../api-key.types.js';

/**
 * An API key a customer issued for a script or a partner: its id, which the
 * key's bearer token names, the SHA-256 of the secret and what it is for.
 * The key itself is shown once and never stored. A revoked key keeps its row,
 * so the history of who issued what survives.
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

  /** A label its owner chose, or `NULL` for one created before names. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  name!: string | null;

  /** What the key may do; both scopes unless its owner restricted it. */
  @Column({ type: 'text', array: true, default: ['read', 'write'] })
  scopes!: ApiKeyScope[];

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  /** Refused from this moment on. */
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  /** When the key last authenticated a request, at most once a minute. */
  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;

  /** Set by a soft revoke; a revoked key is refused from then on. */
  @Column({ name: 'revoked_at', type: 'timestamptz', nullable: true })
  revokedAt!: Date | null;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;
}
