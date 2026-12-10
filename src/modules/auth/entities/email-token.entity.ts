import { Column, Entity, Index, PrimaryColumn } from 'typeorm';
import type { EmailTokenPurpose } from '@nestjs/authentication';

/**
 * A token emailed to prove control of an address: a password reset or an
 * email verification link. Stored by the SHA-256 of the token; the token
 * itself only exists in the mail.
 */
@Entity({ name: 'email_tokens' })
export class EmailTokenEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Index('email_tokens_user_id_purpose_idx')
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ type: 'varchar', length: 32 })
  purpose!: EmailTokenPurpose;

  /** The address the token was sent to, and the only one it works for. */
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  /**
   * Password resets: SHA-256 of the user's password hash when the link was
   * sent, so a password change invalidates the link.
   */
  @Column({ type: 'varchar', length: 64, nullable: true })
  fingerprint!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index('email_tokens_expires_at_idx')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}
