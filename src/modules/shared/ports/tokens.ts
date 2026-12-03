/**
 * @file DI token registry for the shared kernel ports.
 *
 * Tokens are `Symbol.for(...)` values so they are debuggable and stable across
 * bundles. Each token is branded with its port interface via {@link PortToken}
 * so rebinding stays type-safe.
 */
import type { PasswordHasher } from './password-hasher.port.js';
import type { EncryptionService } from './encryption-service.port.js';
import type { TokenIssuer } from './token-issuer.port.js';
import type { IdGenerator } from './id-generator.port.js';
import type { Clock } from './clock.port.js';
import type { CachePort } from './cache.port.js';
import type { Queue } from './queue.port.js';
import type { Mail } from './mail.port.js';
import type { MailStatusStore } from '../../mail/domain/ports/mail-status-store.port.js';
import type { RepositoryPort } from './repository.port.js';
import type { UserRepository } from './user-repository.port.js';
import type { HttpClientPort } from './http-client.port.js';
import type { CircuitBreakerPort } from './circuit-breaker.port.js';
import type { RefreshTokenFamilyRepository } from './refresh-token-family-repository.port.js';
import type { TokenBlacklist } from './token-blacklist.port.js';
import type { PasswordResetTokenPort } from './password-reset-token/password-reset-token.port.js';
import type { OAuth2ProviderPort } from '../../auth/domain/oauth2/oauth2-provider.port.js';
import type { RateLimitStore } from './rate-limit-store.port.js';
import type { ResilienceExecutor } from './resilience-executor.port.js';

/**
 * Branded helper that binds an injection token to its port interface.
 *
 * @typeParam T - The port interface the token represents.
 */
export type PortToken<T> = symbol & { readonly __port: T };

/** Password hashing port token. */
export const PASSWORD_HASHER: PortToken<PasswordHasher> = Symbol.for(
  'PASSWORD_HASHER',
) as PortToken<PasswordHasher>;

/** Token issuance/verification port token. */
export const TOKEN_ISSUER: PortToken<TokenIssuer> = Symbol.for(
  'TOKEN_ISSUER',
) as PortToken<TokenIssuer>;

/** Field-level encryption port token. */
export const ENCRYPTION_SERVICE: PortToken<EncryptionService> = Symbol.for(
  'ENCRYPTION_SERVICE',
) as PortToken<EncryptionService>;

/** Identifier generation port token. */
export const ID_GENERATOR: PortToken<IdGenerator> = Symbol.for(
  'ID_GENERATOR',
) as PortToken<IdGenerator>;

/** Clock port token. */
export const CLOCK: PortToken<Clock> = Symbol.for('CLOCK') as PortToken<Clock>;

/** Cache port token. */
export const CACHE_PORT: PortToken<CachePort> = Symbol.for(
  'CACHE_PORT',
) as PortToken<CachePort>;

/** Backwards-compatible alias for the cache port token. */
export const CACHE: PortToken<CachePort> = CACHE_PORT;

/** Queue port token. */
export const QUEUE: PortToken<Queue> = Symbol.for('QUEUE') as PortToken<Queue>;

/** Mail delivery port token. */
export const MAIL: PortToken<Mail> = Symbol.for('MAIL') as PortToken<Mail>;

/** Backwards-compatible alias for the mail port token. */
export const MAIL_PORT: PortToken<Mail> = MAIL;

/** Mail status store port token. */
export const MAIL_STATUS_STORE: PortToken<MailStatusStore> = Symbol.for(
  'MAIL_STATUS_STORE',
) as PortToken<MailStatusStore>;

/** Repository port token. */
export const REPOSITORY_PORT: PortToken<RepositoryPort<any>> = Symbol.for(
  'REPOSITORY_PORT',
) as PortToken<RepositoryPort<any>>;

/** User repository port token. */
export const USER_REPOSITORY: PortToken<UserRepository> = Symbol.for(
  'USER_REPOSITORY',
) as PortToken<UserRepository>;

/** Refresh-token family repository port token. */
export const REFRESH_TOKEN_FAMILY_REPOSITORY: PortToken<RefreshTokenFamilyRepository> =
  Symbol.for(
    'REFRESH_TOKEN_FAMILY_REPOSITORY',
  ) as PortToken<RefreshTokenFamilyRepository>;

/** Token blacklist port token. */
export const TOKEN_BLACKLIST: PortToken<TokenBlacklist> = Symbol.for(
  'TOKEN_BLACKLIST',
) as PortToken<TokenBlacklist>;

/** Password reset token port token. */
export const PASSWORD_RESET_TOKEN: PortToken<PasswordResetTokenPort> =
  Symbol.for('PASSWORD_RESET_TOKEN') as PortToken<PasswordResetTokenPort>;

/** HTTP client port token. */
export const HTTP_CLIENT_PORT: PortToken<HttpClientPort> = Symbol.for(
  'HTTP_CLIENT_PORT',
) as PortToken<HttpClientPort>;

/** Circuit breaker port token. */
export const CIRCUIT_BREAKER_PORT: PortToken<CircuitBreakerPort> = Symbol.for(
  'CIRCUIT_BREAKER_PORT',
) as PortToken<CircuitBreakerPort>;

/** OAuth2 provider port token. */
export const OAUTH2_PROVIDER: PortToken<OAuth2ProviderPort> = Symbol.for(
  'OAUTH2_PROVIDER',
) as PortToken<OAuth2ProviderPort>;

/** Backwards-compatible alias for the OAuth2 provider port token. */
export const OAUTH2_PROVIDER_PORT: PortToken<OAuth2ProviderPort> =
  OAUTH2_PROVIDER;

/** Backwards-compatible alias for the OAuth2 provider port token. */
export const OAUTH2_PROVIDER_TOKEN: PortToken<OAuth2ProviderPort> =
  OAUTH2_PROVIDER;

/** Backwards-compatible alias for the OAuth2 provider port token. */
export const OAUTH_PROVIDER_PORT: PortToken<OAuth2ProviderPort> =
  OAUTH2_PROVIDER;

/** Sliding-window rate-limit storage port token. */
export const RATE_LIMIT_STORE: PortToken<RateLimitStore> = Symbol.for(
  'RATE_LIMIT_STORE',
) as PortToken<RateLimitStore>;

/** Resilience executor port token. */
export const RESILIENCE_EXECUTOR: PortToken<ResilienceExecutor> = Symbol.for(
  'RESILIENCE_EXECUTOR',
) as PortToken<ResilienceExecutor>;

/** Secrets rotation service token. */
export const SECRETS_ROTATION = Symbol.for('SECRETS_ROTATION');
