import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity.js';

/** The signature algorithms WebAuthn credentials may use here. */
export type PasskeyAlgorithm = 'ES256' | 'RS256' | 'EdDSA';

/**
 * A passkey (a WebAuthn credential) registered to an account: the public key
 * to check its signatures with, and the counter that catches a cloned
 * authenticator. Synced passkeys report no counter and keep it at 0.
 */
@Entity({ name: 'passkeys' })
@Index('passkeys_user_id_idx', ['userId'])
export class PasskeyEntity {
  /** The credential id the authenticator chose, base64url: unique across users. */
  @PrimaryColumn({ type: 'varchar', length: 255 })
  id!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  /** The WebAuthn user handle, base64url: random and shared by a user's passkeys. */
  @Column({ name: 'user_handle', type: 'varchar', length: 128 })
  userHandle!: string;

  /** The public key as SPKI DER, base64url. */
  @Column({ name: 'public_key', type: 'text' })
  publicKey!: string;

  @Column({ type: 'varchar', length: 16 })
  algorithm!: PasskeyAlgorithm;

  /** An unsigned 32-bit counter, which is why it is a `bigint`. */
  @Column({ type: 'bigint' })
  counter!: number;

  /** What the browser reported at registration, such as `internal`. */
  @Column({ type: 'text', array: true, nullable: true })
  transports!: string[] | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'last_used_at', type: 'timestamptz', nullable: true })
  lastUsedAt!: Date | null;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;
}
