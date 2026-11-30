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

@Module({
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
  ],
  exports: [PASSWORD_POLICY, PasswordPolicyEnforcer, LOCKOUT_STORE, TOTP],
})
export class SecurityModule {}
