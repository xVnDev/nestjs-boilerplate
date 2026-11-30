/**
 * @file Abstract base for use cases that enforce a password policy.
 */

import { ValidationDomainError } from '../../shared/domain/domain-error.js';

export abstract class PasswordPolicyProtectedUseCase {
  protected policy: any;

  protected async enforcePasswordPolicy(password: string): Promise<void> {
    if (!this.policy) return;
    const p = this.policy;
    if (typeof p.enforce === 'function') {
      await p.enforce(password);
      return;
    }
    if (typeof p.validate === 'function') {
      await p.validate(password);
      return;
    }
    if (typeof p.execute === 'function') {
      await p.execute(password);
      return;
    }
    if (typeof p.check === 'function') {
      const res = await p.check(password);
      if (
        !res ||
        !res.ok ||
        (Array.isArray(res.reasons) && res.reasons.length > 0)
      ) {
        throw new ValidationDomainError(
          `Password policy violation: ${(res?.reasons ?? []).join(', ')}`,
        );
      }
    }
  }
}
