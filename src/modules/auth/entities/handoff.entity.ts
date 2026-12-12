import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/** Pending browser-to-token-client handoff (PKCE). */
@Entity({ name: 'handoffs' })
export class HandoffEntity {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id!: string;

  @Index('handoffs_user_id_idx')
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'code_challenge', type: 'varchar', length: 255 })
  codeChallenge!: string;

  @Column({ name: 'method', type: 'varchar', length: 64, nullable: true })
  method!: string | null;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @Index('handoffs_expires_at_idx')
  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}
