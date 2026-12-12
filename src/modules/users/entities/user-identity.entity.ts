import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { UserEntity } from './user.entity.js';

/**
 * An external account linked to a local one, as the (provider, subject) pair
 * the provider issued. The subject is stable; the address it may carry is
 * not, so sign-ins are resolved by the pair and never by email.
 */
@Entity({ name: 'user_identities' })
@Index('user_identities_user_id_idx', ['userId'])
export class UserIdentityEntity {
  /** The OIDC provider's config key, such as `google`. */
  @PrimaryColumn({ type: 'varchar', length: 64 })
  provider!: string;

  /** The provider's stable id for the account. */
  @PrimaryColumn({ type: 'varchar', length: 255 })
  subject!: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;
}
