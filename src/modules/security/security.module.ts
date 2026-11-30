/**
 * Composition root for the `security` bounded context.
 */

import { Module } from '@nestjs/common';
import { PASSWORD_POLICY } from './domain/ports/password-policy.port.js';
import { PasswordPolicyMemoryAdapter } from './adapters/password-policy.memory.adapter.js';
import { PasswordPolicyEnforcer } from './application/use-cases/password-policy.enforcer.js';
import { LOCKOUT_STORE } from './domain/ports/lockout-store.port.js';
import { InMemoryLockoutStoreAdapter } from './adapters/lockout-store.memory.adapter.js';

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
  ],
  exports: [PASSWORD_POLICY, PasswordPolicyEnforcer, LOCKOUT_STORE],
})
export class SecurityModule {}
