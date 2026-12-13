import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A sign-in with an OIDC provider that is under way, keyed by `state`: the
 * PKCE verifier, the nonce and the path to land on, which stay server-side.
 * The browser only holds the secret whose hash is the state.
 */
@Entity({ name: 'oidc_logins' })
export class OidcLoginEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  state!: string;

  @Column({ type: 'varchar', length: 64 })
  provider!: string;

  @Column({ name: 'code_verifier', type: 'varchar', length: 128 })
  codeVerifier!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  nonce!: string | null;

  @Column({ name: 'redirect_to', type: 'text', nullable: true })
  redirectTo!: string | null;

  /** Set for "connect your Google account" from a signed-in session. */
  @Column({ name: 'link_user_id', type: 'uuid', nullable: true })
  linkUserId!: string | null;

  @Column({
    name: 'link_session_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  linkSessionId!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index('oidc_logins_expires_at_idx')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}
