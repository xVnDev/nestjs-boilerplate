/**
 * Composition root for the `security` bounded context.
 */

import { Module } from '@nestjs/common';
import { PASSWORD_POLICY } from './domain/ports/password-policy.port.js';
import { PasswordPolicyMemoryAdapter } from './adapters/password-policy.memory.adapter.js';
import { PasswordPolicyEnforcer } from './application/use-cases/password-policy.enforcer.js';
import { LOCKOUT_STORE } from './domain/ports/lockout-store.port.js';
import { InMemoryLockoutStoreAdapter } from './adapters/lockout-store.memory.adapter.js';
import { TOTP } from './domain/ports/totp.port.js';
import { TotpOtplibAdapter } from './adapters/totp.otplib.adapter.js';
import { TOTP_SECRET_STORE } from './domain/ports/totp-secret-store.port.js';
import { TotpSecretStoreMemoryAdapter } from './adapters/totp-secret-store.memory.adapter.js';
import { EnrollTotpUseCase } from './application/use-cases/enroll-totp.use-case.js';
import { ToggleTotpUseCase } from './application/use-cases/toggle-totp.use-case.js';
import { TotpController } from './interfaces/controllers/totp.controller.js';

@Module({
  controllers: [TotpController],
  providers: [
    {
      provide: PASSWORD_POLICY,
      useFactory: () => new PasswordPolicyMemoryAdapter(),
    },
    PasswordPolicyEnforcer,
    {
      provide: LOCKOUT_STORE,
      useFactory: () => new InMemoryLockoutStoreAdapter(),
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
      useFactory: (totp: any, store: any) => new EnrollTotpUseCase(totp, store),
      inject: [TOTP, TOTP_SECRET_STORE],
    },
    {
      provide: ToggleTotpUseCase,
      useFactory: (totp: any, store: any) => new ToggleTotpUseCase(totp, store),
      inject: [TOTP, TOTP_SECRET_STORE],
    },
  ],
  exports: [PASSWORD_POLICY, PasswordPolicyEnforcer, LOCKOUT_STORE, TOTP, TOTP_SECRET_STORE, EnrollTotpUseCase, ToggleTotpUseCase],
})
export class SecurityModule {}
