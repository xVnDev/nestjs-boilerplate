import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A refresh-token family: every rotation of one sign-in. Revoking the family
 * covers tokens saved after the revocation, so a refresh that loses a race
 * cannot keep a stolen token alive.
 */
@Entity({ name: 'refresh_token_families' })
export class RefreshTokenFamilyEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Index('refresh_token_families_user_id_idx')
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ type: 'boolean', default: false })
  revoked!: boolean;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

/** One rotation of a refresh-token family. `id` is the SHA-256 of the token. */
@Entity({ name: 'refresh_tokens' })
export class RefreshTokenEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Index('refresh_tokens_family_id_idx')
  @Column({ name: 'family_id', type: 'varchar', length: 64 })
  familyId!: string;

  @Index('refresh_tokens_user_id_idx')
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  /** The family cannot be extended past this, however often it rotates. */
  @Index('refresh_tokens_family_expires_at_idx')
  @Column({ name: 'family_expires_at', type: 'timestamptz' })
  familyExpiresAt!: Date;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt!: Date | null;

  /** Claims set at sign-in that every token of the family carries. */
  @Column({ type: 'jsonb', nullable: true })
  claims!: Record<string, unknown> | null;
}
