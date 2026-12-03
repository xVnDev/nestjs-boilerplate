/**
 * @file Composition root for the `auth` bounded context.
 */

import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { forwardRef } from '@nestjs/common';
import { UserModule } from '../user/user.module.js';
import { SecurityModule } from '../security/security.module.js';
import { PasswordPolicyEnforcer } from '../security/application/use-cases/password-policy.enforcer.js';
import { AuditEmitter } from '../security/application/audit.emitter.js';
import { SecretRotationService } from '../security/application/secret-rotation.service.js';
import { QueueModule } from '../shared/infrastructure/queue/queue.module.js';
import { authConfig, AUTH_CONFIG } from '../../common/config/auth.config.js';
import {
  oauthConfig,
  OAUTH2_CONFIG,
} from '../../common/config/oauth.config.js';
import type { OAuth2Config as OAuth2ConfigType } from '../../common/config/oauth.config.js';
import type { AuthConfig as AuthConfigType } from '../../common/config/auth.config.js';
import { LocalStrategy } from './strategies/local.strategy.js';
import { LOCKOUT_STORE } from '../security/domain/ports/lockout-store.port.js';
import { lockoutConfig, LOCKOUT_CONFIG, type LockoutConfig } from '../../common/config/lockout.config.js';
import { LockoutPolicy } from '../security/domain/lockout-policy.js';
import { TOTP_SECRET_STORE } from '../security/domain/ports/totp-secret-store.port.js';
import { MfaChallengeService } from '../security/application/use-cases/mfa-challenge.service.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { JwtAuthGuard } from './interfaces/guards/jwt-auth.guard.js';
import { LoginUseCase } from './use-cases/login.use-case.js';
import { RegisterUserUseCase } from './use-cases/register-user.use-case.js';
import { ForgotPasswordUseCase } from './use-cases/forgot-password.use-case.js';
import { ResetPasswordUseCase } from './use-cases/reset-password.use-case.js';
import { ChangePasswordUseCase } from './use-cases/change-password.use-case.js';
import { SelfUnlockUseCase } from './use-cases/self-unlock.use-case.js';
import { RotateRefreshTokenUseCase } from './use-cases/rotate-refresh-token.use-case.js';
import { RevokeTokensUseCase } from './use-cases/revoke-tokens.use-case.js';
import { LinkOrCreateUserUseCase } from './use-cases/link-or-create-user.use-case.js';
import { GoogleOAuth2Adapter } from './adapters/oauth2/providers/google-oauth2.adapter.js';
import { MicrosoftOAuth2Adapter } from './adapters/oauth2/providers/microsoft-oauth2.adapter.js';
import { GitHubOAuth2Adapter } from './adapters/oauth2/providers/github-oauth2.adapter.js';
import { AppleOAuth2Adapter } from './adapters/oauth2/providers/apple-oauth2.adapter.js';
import { XOAuth2Adapter } from './adapters/oauth2/providers/x-oauth2.adapter.js';
import { AuthController } from './interfaces/auth.controller.js';
import { AuthRegisterController } from './interfaces/controllers/auth-register.controller.js';
import { AuthLoginController } from './interfaces/controllers/auth-login.controller.js';
import { ForgotPasswordController } from './interfaces/controllers/forgot-password.controller.js';
import { ResetPasswordController } from './interfaces/controllers/reset-password.controller.js';
import { ChangePasswordController } from './interfaces/controllers/change-password.controller.js';
import { UnlockController } from './interfaces/controllers/unlock.controller.js';
import { OAuth2CallbackController } from './interfaces/oauth2-callback.controller.js';
import { RolesGuard } from './interfaces/guards/roles.guard.js';
import { OAuth2AuthGuard } from './interfaces/guards/oauth2-auth.guard.js';
import { KeyRegistryAdapter } from './adapters/key-registry.adapter.js';
import { JwtTokenIssuerAdapter } from './adapters/jwt-token-issuer.adapter.js';
import { MemoryTokenIssuerAdapter } from './adapters/memory-token-issuer.adapter.js';
import { MemoryRefreshTokenFamilyRepository } from './adapters/memory-refresh-token-family.repository.js';
import { MemoryTokenBlacklistAdapter } from './adapters/memory-token-blacklist.adapter.js';
import { InMemoryPasswordResetTokenAdapter } from '../shared/ports/password-reset-token/in-memory-password-reset-token.adapter.js';
import {
  TOKEN_ISSUER,
  REFRESH_TOKEN_FAMILY_REPOSITORY,
  TOKEN_BLACKLIST,
  PASSWORD_RESET_TOKEN,
  USER_REPOSITORY,
  ID_GENERATOR,
  PASSWORD_HASHER,
  QUEUE,
} from '../shared/ports/tokens.js';

@Module({
  imports: [
    ConfigModule.forFeature(authConfig),
    ConfigModule.forFeature(oauthConfig),
    ConfigModule.forFeature(lockoutConfig),
    forwardRef(() => UserModule),
    QueueModule,
    forwardRef(() => SecurityModule),
  ],
  controllers: [
    AuthController,
    OAuth2CallbackController,
    AuthRegisterController,
    AuthLoginController,
    ForgotPasswordController,
    ResetPasswordController,
    ChangePasswordController,
    UnlockController,
  ],
  providers: [
    LocalStrategy,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
    OAuth2AuthGuard,
    {
      provide: LoginUseCase,
      useFactory: (
        users: any,
        hasher: any,
        issuer: any,
        queue: any,
        families?: any,
        lockoutStore?: any,
        totpStore?: any,
        mfaChallenge?: any,
        audit?: any,
      ) =>
        new LoginUseCase(
          users,
          hasher,
          issuer,
          queue,
          families,
          lockoutStore,
          totpStore,
          mfaChallenge,
          audit,
        ),
      inject: [
        USER_REPOSITORY,
        PASSWORD_HASHER,
        TOKEN_ISSUER,
        QUEUE,
        { token: REFRESH_TOKEN_FAMILY_REPOSITORY, optional: true },
        { token: LOCKOUT_STORE, optional: true },
        { token: TOTP_SECRET_STORE, optional: true },
        { token: MfaChallengeService, optional: true },
        { token: AuditEmitter, optional: true },
      ],
    },
    RotateRefreshTokenUseCase,
    {
      provide: KeyRegistryAdapter,
      useFactory: (cfg: AuthConfigType) => new KeyRegistryAdapter(cfg),
      inject: [AUTH_CONFIG],
    },
    {
      provide: TOKEN_ISSUER,
      useFactory: (
        cfg: AuthConfigType,
        registry: KeyRegistryAdapter,
        rotation?: SecretRotationService,
      ) => {
        if (
          cfg.privateKeyPath &&
          cfg.publicKeyPath &&
          existsSync(cfg.privateKeyPath) &&
          existsSync(cfg.publicKeyPath)
        ) {
          return new JwtTokenIssuerAdapter(registry, cfg, rotation);
        }
        return new MemoryTokenIssuerAdapter(cfg);
      },
      inject: [
        AUTH_CONFIG,
        KeyRegistryAdapter,
        { token: SecretRotationService, optional: true },
      ],
    },
    {
      provide: REFRESH_TOKEN_FAMILY_REPOSITORY,
      useFactory: () => new MemoryRefreshTokenFamilyRepository(),
    },
    {
      provide: TOKEN_BLACKLIST,
      useFactory: () => new MemoryTokenBlacklistAdapter(60_000),
    },
    RevokeTokensUseCase,
    {
      provide: LinkOrCreateUserUseCase,
      useFactory: (users: any) => new LinkOrCreateUserUseCase(users),
      inject: [USER_REPOSITORY],
    },
    {
      provide: ID_GENERATOR,
      /* v8 ignore next */
      useFactory: () => ({ next: () => randomUUID() }),
    },
    {
      provide: RegisterUserUseCase,
      useFactory: (users: any, hasher: any, idGen: any, enforcer: any) =>
        new RegisterUserUseCase(users, hasher, idGen, enforcer),
      inject: [
        USER_REPOSITORY,
        PASSWORD_HASHER,
        ID_GENERATOR,
        PasswordPolicyEnforcer,
      ],
    },
    {
      provide: PASSWORD_RESET_TOKEN,
      useFactory: () => new InMemoryPasswordResetTokenAdapter(),
    },
    {
      provide: ForgotPasswordUseCase,
      useFactory: (users: any, resetTokens: any, queue: any) =>
        new ForgotPasswordUseCase(users, resetTokens, queue),
      inject: [USER_REPOSITORY, PASSWORD_RESET_TOKEN, QUEUE],
    },
    {
      provide: ResetPasswordUseCase,
      useFactory: (
        users: any,
        hasher: any,
        resetTokens: any,
        families: any,
        blacklist: any,
        enforcer: any,
        audit?: any,
      ) =>
        new ResetPasswordUseCase(
          users,
          hasher,
          resetTokens,
          families,
          blacklist,
          enforcer,
          audit,
        ),
      inject: [
        USER_REPOSITORY,
        PASSWORD_HASHER,
        PASSWORD_RESET_TOKEN,
        { token: REFRESH_TOKEN_FAMILY_REPOSITORY, optional: true },
        TOKEN_BLACKLIST,
        PasswordPolicyEnforcer,
        { token: AuditEmitter, optional: true },
      ],
    },
    {
      provide: ChangePasswordUseCase,
      useFactory: (
        users: any,
        hasher: any,
        families: any,
        blacklist: any,
        revokeTokens: any,
        enforcer: any,
      ) =>
        new ChangePasswordUseCase(
          users,
          hasher,
          families,
          blacklist,
          revokeTokens,
          enforcer,
        ),
      inject: [
        USER_REPOSITORY,
        PASSWORD_HASHER,
        { token: REFRESH_TOKEN_FAMILY_REPOSITORY, optional: true },
        TOKEN_BLACKLIST,
        RevokeTokensUseCase,
        PasswordPolicyEnforcer,
      ],
    },
    {
      provide: GoogleOAuth2Adapter,
      useFactory: (cfg: OAuth2ConfigType) =>
        new GoogleOAuth2Adapter({
          clientId: cfg.google.clientId,
          clientSecret: cfg.google.clientSecret,
          callbackURL: cfg.google.callbackURL,
          callbackUrl: cfg.google.callbackUrl,
        }),
      inject: [OAUTH2_CONFIG],
    },
    {
      provide: MicrosoftOAuth2Adapter,
      useFactory: (cfg: OAuth2ConfigType) =>
        new MicrosoftOAuth2Adapter({
          clientId: cfg.microsoft.clientId,
          clientSecret: cfg.microsoft.clientSecret,
          callbackURL: cfg.microsoft.callbackURL,
          callbackUrl: cfg.microsoft.callbackUrl,
          tenant: cfg.microsoft.tenant,
        }),
      inject: [OAUTH2_CONFIG],
    },
    {
      provide: GitHubOAuth2Adapter,
      useFactory: (cfg: OAuth2ConfigType) =>
        new GitHubOAuth2Adapter({
          clientId: cfg.github.clientId,
          clientSecret: cfg.github.clientSecret,
          callbackURL: cfg.github.callbackURL,
          callbackUrl: cfg.github.callbackUrl,
        }),
      inject: [OAUTH2_CONFIG],
    },
    {
      provide: AppleOAuth2Adapter,
      useFactory: (cfg: OAuth2ConfigType) =>
        new AppleOAuth2Adapter({
          clientId: cfg.apple.clientId,
          clientSecret: cfg.apple.clientSecret,
          callbackURL: cfg.apple.callbackURL,
          callbackUrl: cfg.apple.callbackUrl,
          teamId: cfg.apple.teamId,
          keyId: cfg.apple.keyId,
          privateKeyPath: cfg.apple.privateKeyPath,
        }),
      inject: [OAUTH2_CONFIG],
    },
    {
      provide: XOAuth2Adapter,
      useFactory: (cfg: OAuth2ConfigType) =>
        new XOAuth2Adapter({
          clientId: cfg.x.clientId,
          clientSecret: cfg.x.clientSecret,
          callbackURL: cfg.x.callbackURL,
          callbackUrl: cfg.x.callbackUrl,
          usePkce: cfg.x.usePkce,
        }),
      inject: [OAUTH2_CONFIG],
    },
    {
      provide: SelfUnlockUseCase,
      useFactory: (users: any, resetTokens: any, lockoutStore?: any) =>
        new SelfUnlockUseCase(users, resetTokens, lockoutStore),
      inject: [USER_REPOSITORY, PASSWORD_RESET_TOKEN, { token: LOCKOUT_STORE, optional: true }],
    },
  ],
  exports: [
    LocalStrategy,
    JwtStrategy,
    JwtAuthGuard,
    RolesGuard,
    LoginUseCase,
    ResetPasswordUseCase,
    RotateRefreshTokenUseCase,
    KeyRegistryAdapter,
    TOKEN_ISSUER,
    REFRESH_TOKEN_FAMILY_REPOSITORY,
    TOKEN_BLACKLIST,
    RevokeTokensUseCase,
    LinkOrCreateUserUseCase,
    GoogleOAuth2Adapter,
    MicrosoftOAuth2Adapter,
    GitHubOAuth2Adapter,
    AppleOAuth2Adapter,
    XOAuth2Adapter,
  ],
})
export class AuthModule {}
