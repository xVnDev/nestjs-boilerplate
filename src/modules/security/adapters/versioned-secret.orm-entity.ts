/**
 * @file Versioned secret row persisted by the encrypted TypeORM adapter.
 */

import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

@Entity('versioned_secrets')
@Index('UQ_versioned_secrets_purpose_version', ['purpose', 'version'], {
  unique: true,
})
@Index('IDX_versioned_secrets_purpose_active', ['purpose', 'isActive'])
export class VersionedSecretOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 64 })
  purpose!: string;

  @Column({ type: 'integer' })
  version!: number;

  @Column({ type: 'text' })
  ciphertext!: string;

  /* v8 ignore start -- decorator metadata emits an uncoverable Date guard */
  @Column({ type: 'timestamp with time zone' })
  createdAt!: Date;
  /* v8 ignore stop */

  @Column({ type: 'boolean', default: false })
  isActive!: boolean;
}
