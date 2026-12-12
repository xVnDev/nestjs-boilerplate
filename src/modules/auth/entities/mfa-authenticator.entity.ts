import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One user's TOTP authenticator. The secret is sealed by the package's
 * cipher before it is stored; `pendingSecret` holds a replacement until it
 * is confirmed.
 */
@Entity({ name: 'mfa_authenticators' })
export class MfaAuthenticatorEntity {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ type: 'text' })
  secret!: string;

  @Column({ type: 'boolean', default: false })
  confirmed!: boolean;

  @Column({ name: 'pending_secret', type: 'text', nullable: true })
  pendingSecret!: string | null;

  @Column({ name: 'last_used_step', type: 'integer', nullable: true })
  lastUsedStep!: number | null;
}
