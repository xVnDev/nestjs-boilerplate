import 'reflect-metadata';
import { DataSource, type DataSourceOptions } from 'typeorm';
import {
  migrationFiles,
  typeormConfig,
  type TypeOrmConfig,
} from '../config/typeorm.config.js';
import { ApiKeyEntity } from '../modules/auth/entities/api-key.entity.js';
import { EmailTokenEntity } from '../modules/auth/entities/email-token.entity.js';
import { MfaAuthenticatorEntity } from '../modules/auth/entities/mfa-authenticator.entity.js';
import { MfaFailureEntity } from '../modules/auth/entities/mfa-failure.entity.js';
import { MfaRecoveryCodeEntity } from '../modules/auth/entities/mfa-recovery-code.entity.js';
import { HandoffEntity } from '../modules/auth/entities/handoff.entity.js';
import { MagicLinkCodeEntity } from '../modules/auth/entities/magic-link-code.entity.js';
import { MagicLinkEntity } from '../modules/auth/entities/magic-link.entity.js';
import { OidcLoginEntity } from '../modules/auth/entities/oidc-login.entity.js';
import { PasskeyChallengeEntity } from '../modules/auth/entities/passkey-challenge.entity.js';
import { PasskeyEntity } from '../modules/auth/entities/passkey.entity.js';
import {
  RefreshTokenEntity,
  RefreshTokenFamilyEntity,
} from '../modules/auth/entities/refresh-token.entity.js';
import { SessionEntity } from '../modules/auth/entities/session.entity.js';
import { SecurityEventEntity } from '../modules/auth/entities/security-event.entity.js';
import { UserEntity } from '../modules/users/entities/user.entity.js';
import { UserIdentityEntity } from '../modules/users/entities/user-identity.entity.js';

/**
 * The options the TypeORM CLI and the migration tests connect with.
 *
 * The app registers `TypeOrmModule` instead, with `autoLoadEntities` on so
 * `forFeature()` finds every entity without a list. The CLI has no module, so
 * the entities and migrations are named here; add a new entity to this list
 * so `migration:generate` sees it.
 */
export const dataSourceOptions = (): DataSourceOptions => {
  const config = typeormConfig() as unknown as TypeOrmConfig;
  const {
    autoLoadEntities: _autoLoadEntities,
    retryAttempts: _retryAttempts,
    retryDelay: _retryDelay,
    ...options
  } = config;

  return {
    ...options,
    entities: [
      UserEntity,
      SessionEntity,
      RefreshTokenFamilyEntity,
      RefreshTokenEntity,
      EmailTokenEntity,
      MfaAuthenticatorEntity,
      MfaRecoveryCodeEntity,
      MfaFailureEntity,
      MagicLinkEntity,
      MagicLinkCodeEntity,
      HandoffEntity,
      UserIdentityEntity,
      OidcLoginEntity,
      PasskeyEntity,
      PasskeyChallengeEntity,
      ApiKeyEntity,
      SecurityEventEntity,
    ],
    migrations: [migrationFiles],
    // The CLI decides when to migrate; never on an ad-hoc connection.
    migrationsRun: false,
    synchronize: false,
  } as DataSourceOptions;
};

/**
 * The connection `typeorm` commands (`-d src/typeorm/data-source.ts`) load.
 *
 * Exported only as the default: TypeORM counts every DataSource among the
 * module's exports and refuses a file that exports two, even when both names
 * point at the same instance.
 */
export default new DataSource(dataSourceOptions());
