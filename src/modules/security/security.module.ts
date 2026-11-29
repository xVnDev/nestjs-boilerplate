/**
 * Composition root for the `security` bounded context.
 */

import { Module } from '@nestjs/common';
import { PASSWORD_POLICY } from './domain/ports/password-policy.port.js';
import { PasswordPolicyMemoryAdapter } from './adapters/password-policy.memory.adapter.js';
import { PasswordPolicyEnforcer } from './application/use-cases/password-policy.enforcer.js';

@Module({
  providers: [
    {
      provide: PASSWORD_POLICY,
      useFactory: () => new PasswordPolicyMemoryAdapter(),
    },
    PasswordPolicyEnforcer,
  ],
  exports: [PASSWORD_POLICY, PasswordPolicyEnforcer],
})
export class SecurityModule {}