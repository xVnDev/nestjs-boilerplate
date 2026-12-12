import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** Pending magic-link token hash. Raw token is never stored. */
@Entity({ name: 'magic_links' })
export class MagicLinkEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Index('magic_links_email_idx')
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index('magic_links_expires_at_idx')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'redirect_to', type: 'text', nullable: true })
  redirectTo!: string | null;
}
