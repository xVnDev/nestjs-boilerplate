import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** One-time code emailed with a magic link. */
@Entity({ name: 'magic_link_codes' })
export class MagicLinkCodeEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Index('magic_link_codes_key_idx')
  @Column({ type: 'varchar', length: 64 })
  key!: string;

  @Column({ type: 'varchar', length: 64 })
  hash!: string;

  @Index('magic_link_codes_link_id_idx')
  @Column({ name: 'link_id', type: 'varchar', length: 64 })
  linkId!: string;

  @Index('magic_link_codes_email_idx')
  @Column({ type: 'varchar', length: 320 })
  email!: string;

  @Column({ type: 'integer', default: 0 })
  attempts!: number;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index('magic_link_codes_expires_at_idx')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}
