/**
 * Composition root for the `security` bounded context.
 */

import { forwardRef, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PASSWORD_POLICY } from './domain/ports/password-policy.port.js';
import { PasswordPolicyMemoryAdapter } from './adapters/password-policy.memory.adapter.js';
import { PasswordPolicyEnforcer } from './application/use-cases/password-policy.enforcer.js';
import { LOCKOUT_STORE } from './domain/ports/lockout-store.port.js';
import { InMemoryLockoutStoreAdapter } from './adapters/lockout-store.memory.adapter.js';
import {
  lockoutConfig,
  LOCKOUT_CONFIG,
  type LockoutConfig,
} from '../../common/config/lockout.config.js';
import { TOTP } from './domain/ports/totp.port.js';
import { TotpOtplibAdapter } from './adapters/totp.otplib.adapter.js';
import { TOTP_SECRET_STORE } from './domain/ports/totp-secret-store.port.js';
import { TotpSecretStoreMemoryAdapter } from './adapters/totp-secret-store.memory.adapter.js';
import { RECOVERY_CODE } from './domain/ports/recovery-code.port.js';
import { RecoveryCodeMemoryAdapter } from './adapters/recovery-code.memory.adapter.js';
import { OTP } from './domain/ports/otp.port.js';
import { OtpMemoryAdapter } from './adapters/otp.memory.adapter.js';
import { OTP_NOTIFIER } from './domain/ports/otp-notifier.port.js';
import { OtpNotifierMemoryAdapter } from './adapters/otp-notifier.memory.adapter.js';
import { MAGIC_LINK_TOKEN } from './domain/ports/magic-link-token.port.js';
import { MagicLinkTokenMemoryAdapter } from './adapters/magic-link-token.memory.adapter.js';
import { EnrollTotpUseCase } from './application/use-cases/enroll-totp.use-case.js';
import { UserModule } from '../user/user.module.js';
import { AuthModule } from '../auth/auth.module.js';
import { ToggleTotpUseCase } from './application/use-cases/toggle-totp.use-case.js';
import { TotpController } from './interfaces/controllers/totp.controller.js';
import { MfaChallengeController } from './interfaces/controllers/mfa-challenge.controller.js';
import { RecoveryCodeController } from './interfaces/controllers/recovery-code.controller.js';
import { OtpController } from './interfaces/controllers/otp.controller.js';
import { MagicLinkController } from './interfaces/controllers/magic-link.controller.js';
import { MfaChallengeService } from './application/use-cases/mfa-challenge.service.js';
import { VerifyRecoveryCodeUseCase } from './application/use-cases/verify-recovery-code.use-case.js';
import { RequestOtpUseCase } from './application/use-cases/request-otp.use-case.js';
import { VerifyOtpUseCase } from './application/use-cases/verify-otp.use-case.js';
import { RequestMagicLinkUseCase } from './application/use-cases/request-magic-link.use-case.js';
import { VerifyMagicLinkUseCase } from './application/use-cases/verify-magic-link.use-case.js';
import { DEVICE_TOKEN } from './domain/ports/device-token.port.js';
import { InMemoryDeviceTokenAdapter } from './adapters/device-token.memory.adapter.js';
import { RegisterDeviceUseCase } from './application/use-cases/register-device.use-case.js';
import { ListDevicesUseCase } from './application/use-cases/list-devices.use-case.js';
import { RevokeDeviceUseCase } from './application/use-cases/revoke-device.use-case.js';
import { DeviceController } from './interfaces/controllers/device.controller.js';
import { ID_GENERATOR } from '../shared/ports/tokens.js';
import { randomUUID } from 'node:crypto';
import {
  rateLimitConfig,
  RATE_LIMIT_CONFIG,
  type RateLimitConfig,
} from '../../common/config/rate-limit.config.js';
import { ACCOUNT_RATE_LIMIT } from './domain/ports/account-rate-limit.port.js';
import { InMemoryAccountRateLimitAdapter } from './adapters/account-rate-limit.memory.adapter.js';
import { AccountRateLimitGuard } from './interfaces/guards/account-rate-limit.guard.js';
import { AUDIT_LOG } from './domain/ports/audit-log.port.js';
import { AuditLogMemoryAdapter } from './adapters/audit-log.memory.adapter.js';
import { AuditLogTypeOrmAdapter } from './adapters/audit-log.typeorm.adapter.js';
import { AuditEventOrmEntity } from './adapters/audit-event.orm-entity.js';
import { getRepositoryToken, TypeOrmModule } from '@nestjs/typeorm';
import type { Repository } from 'typeorm';
import { isDatabaseConfigured } from '../../common/config/database.config.js';
import { AuditEmitter } from './application/audit.emitter.js';
import { LockoutGuardService } from './application/use-cases/lockout-guard.service.js';
import { VERSIONED_SECRET_STORE } from './domain/ports/versioned-secret-store.port.js';
import { VersionedSecretStoreMemoryAdapter } from './adapters/versioned-secret-store.memory.adapter.js';
import { VersionedSecretStoreTypeOrmAdapter } from './adapters/versioned-secret-store.typeorm.adapter.js';
import { VersionedSecretOrmEntity } from './adapters/versioned-secret.orm-entity.js';
import { ENCRYPTION_SERVICE } from '../shared/ports/tokens.js';
import { CryptoModule } from '../shared/crypto/crypto.module.js';
import type { EncryptionService } from '../shared/ports/encryption-service.port.js';
import { SecretRotationService } from './application/secret-rotation.service.js';
import { authConfig, AUTH_CONFIG } from '../../common/config/auth.config.js';
import type { AuthConfig as AuthConfigType } from '../../common/config/auth.config.js';

@Module({
  imports: [
    forwardRef(() => UserModule),
    forwardRef(() => AuthModule),
    CryptoModule,
    ConfigModule.forFeature(rateLimitConfig),
    ConfigModule.forFeature(authConfig),
    ConfigModule.forFeature(lockoutConfig),
    ...(isDatabaseConfigured()
      ? [
          TypeOrmModule.forFeature([
            AuditEventOrmEntity,
            VersionedSecretOrmEntity,
          ]),
        ]
      : []),
  ],
  controllers: [
    TotpController,
    MfaChallengeController,
    RecoveryCodeController,
    OtpController,
    MagicLinkController,
    DeviceController,
  ],
  providers: [
    {
      provide: PASSWORD_POLICY,
      useFactory: () => new PasswordPolicyMemoryAdapter(),
    },
    PasswordPolicyEnforcer,
    {
      provide: LOCKOUT_STORE,
      useFactory: (cfg?: LockoutConfig) =>
        new InMemoryLockoutStoreAdapter({
          maxFailedAttempts: cfg?.maxFailedAttempts ?? 5,
          windowSeconds: cfg?.windowSeconds ?? 900,
          temporaryLockSeconds: cfg?.temporaryLockSeconds ?? 1800,
          permanentAfterCycles: cfg?.permanentAfterCycles ?? 3,
        }),
      inject: [{ token: LOCKOUT_CONFIG, optional: true }],
    },
    {
      provide: TOTP,
      useFactory: () => new TotpOtplibAdapter(1),
    },
    {
      provide: TOTP_SECRET_STORE,
      useFactory: () => new TotpSecretStoreMemoryAdapter(),
    },
    {
      provide: EnrollTotpUseCase,
      useFactory: (totp: any, store: any, recovery: any, audit: any) =>
        new EnrollTotpUseCase(totp, store, recovery, audit),
      inject: [
        TOTP,
        TOTP_SECRET_STORE,
        { token: RECOVERY_CODE, optional: true },
        { token: AuditEmitter, optional: true },
      ],
    },
    {
      provide: ToggleTotpUseCase,
      useFactory: (totp: any, store: any, audit: any) =>
        new ToggleTotpUseCase(totp, store, audit),
      inject: [
        TOTP,
        TOTP_SECRET_STORE,
        { token: AuditEmitter, optional: true },
      ],
    },
    {
      provide: MfaChallengeService,
      useFactory: () => new MfaChallengeService(),
    },
    {
      provide: VerifyRecoveryCodeUseCase,
      useFactory: (recovery: any, audit: any) =>
        new VerifyRecoveryCodeUseCase(recovery, audit),
      inject: [{ token: RECOVERY_CODE, optional: true }, AuditEmitter],
    },
    {
      provide: RequestOtpUseCase,
      useFactory: (otp: any, notifier: any) =>
        new RequestOtpUseCase(otp, notifier),
      inject: [OTP, OTP_NOTIFIER],
    },
    {
      provide: VerifyOtpUseCase,
      useFactory: (otp: any, audit: any) => new VerifyOtpUseCase(otp, audit),
      inject: [OTP, AuditEmitter],
    },
    {
      provide: MAGIC_LINK_TOKEN,
      useFactory: () => new MagicLinkTokenMemoryAdapter(),
    },
    {
      provide: RequestMagicLinkUseCase,
      useFactory: (tokenPort: any, notifier: any) =>
        new RequestMagicLinkUseCase(tokenPort, notifier),
      inject: [MAGIC_LINK_TOKEN, OTP_NOTIFIER],
    },
    {
      provide: VerifyMagicLinkUseCase,
      useFactory: (tokenPort: any, audit: any) =>
        new VerifyMagicLinkUseCase(tokenPort, audit),
      inject: [MAGIC_LINK_TOKEN, AuditEmitter],
    },
    {
      provide: RECOVERY_CODE,
      useFactory: () => new RecoveryCodeMemoryAdapter(),
    },
    {
      provide: OTP,
      useFactory: () => new OtpMemoryAdapter(),
    },
    {
      provide: OTP_NOTIFIER,
      useFactory: () => new OtpNotifierMemoryAdapter(),
    },
    {
      provide: DEVICE_TOKEN,
      useFactory: () => new InMemoryDeviceTokenAdapter(),
    },
    {
      provide: ID_GENERATOR,
      useFactory: () => ({ next: () => randomUUID() }),
    },
    AccountRateLimitGuard,
    RegisterDeviceUseCase,
    ListDevicesUseCase,
    RevokeDeviceUseCase,
    {
      provide: ACCOUNT_RATE_LIMIT,
      useFactory: (cfg: RateLimitConfig) =>
        new InMemoryAccountRateLimitAdapter({
          windowSeconds: cfg?.account?.windowSeconds ?? 60,
          limit: cfg?.account?.limit ?? 10,
        }),
      inject: [RATE_LIMIT_CONFIG],
    },
    {
      provide: AUDIT_LOG,
      useFactory: (repository?: Repository<AuditEventOrmEntity>) =>
        repository
          ? new AuditLogTypeOrmAdapter(repository)
          : new AuditLogMemoryAdapter(),
      inject: [
        { token: getRepositoryToken(AuditEventOrmEntity), optional: true },
      ],
    },
    {
      provide: AuditEmitter,
      useFactory: (auditLog: any) => new AuditEmitter(auditLog),
      inject: [AUDIT_LOG],
    },
    {
      provide: VERSIONED_SECRET_STORE,
      useFactory: (
        repository?: Repository<VersionedSecretOrmEntity>,
        encryption?: EncryptionService,
      ) =>
        repository && encryption
          ? new VersionedSecretStoreTypeOrmAdapter(repository, encryption)
          : new VersionedSecretStoreMemoryAdapter(),
      inject: [
        {
          token: getRepositoryToken(VersionedSecretOrmEntity),
          optional: true,
        },
        { token: ENCRYPTION_SERVICE, optional: true },
      ],
    },
    {
      provide: SecretRotationService,
      useFactory: (store: any, cfg?: AuthConfigType, audit?: any) =>
        new SecretRotationService(
          store,
          { graceMs: cfg?.secretRotationGraceMs },
          audit,
        ),
      inject: [
        VERSIONED_SECRET_STORE,
        { token: AUTH_CONFIG, optional: true },
        { token: AuditEmitter, optional: true },
      ],
    },
    {
      provide: LockoutGuardService,
      useFactory: (store: any, audit: any) =>
        new LockoutGuardService(store, audit),
      inject: [LOCKOUT_STORE, AuditEmitter],
    },
  ],
  exports: [
    PASSWORD_POLICY,
    PasswordPolicyEnforcer,
    LOCKOUT_STORE,
    TOTP,
    TOTP_SECRET_STORE,
    RECOVERY_CODE,
    OTP,
    OTP_NOTIFIER,
    MAGIC_LINK_TOKEN,
    DEVICE_TOKEN,
    ID_GENERATOR,
    ACCOUNT_RATE_LIMIT,
    AUDIT_LOG,
    AuditEmitter,
    VERSIONED_SECRET_STORE,
    SecretRotationService,
    LockoutGuardService,
    AccountRateLimitGuard,
    RegisterDeviceUseCase,
    ListDevicesUseCase,
    RevokeDeviceUseCase,
    EnrollTotpUseCase,
    ToggleTotpUseCase,
    MfaChallengeService,
  ],
})
export class SecurityModule {}
