/**
 * @file Password policy enforcer.
 */

import { Injectable, Inject } from '@nestjs/common';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { PASSWORD_POLICY } from '../../domain/ports/password-policy.port.js';
import type {
  PasswordPolicyPort,
  PasswordPolicyResult,
} from '../../domain/ports/password-policy.port.js';

function isPolicy(v: unknown): v is PasswordPolicyPort {
  return !!v && typeof (v as any).check === 'function';
}

@Injectable()
export class PasswordPolicyEnforcer {
  private readonly policy: PasswordPolicyPort;

  public constructor(
    @Inject(PASSWORD_POLICY) policyOrArg?: PasswordPolicyPort | any,
  ) {
    if (isPolicy(policyOrArg)) {
      this.policy = policyOrArg;
    } else if (policyOrArg && isPolicy(policyOrArg.policy)) {
      this.policy = policyOrArg.policy;
    } else {
      // fallback: try to find a policy among args not applicable here
      this.policy = policyOrArg as PasswordPolicyPort;
    }
  }

  private extractPassword(input: unknown): string {
    const obj = input as any;
    if (typeof input === 'string') return input;
    return String(
      obj?.password ??
        obj?.newPassword ??
        obj?.dto?.password ??
        obj?.dto?.newPassword ??
        '',
    );
  }

  public async check(password: string): Promise<PasswordPolicyResult> {
    return this.policy.check(password);
  }

  public async enforce(password: string): Promise<void> {
    const p = this.policy as any;
    if (typeof p.enforce === 'function' && p !== this) {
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
      const result = await p.check(password);
      if (
        !result ||
        !result.ok ||
        (Array.isArray(result.reasons) && result.reasons.length > 0)
      ) {
        throw new ValidationDomainError(
          `Password policy violation: ${(result?.reasons ?? []).join(', ')}`,
        );
      }
      return;
    }
  }

  public async validate(password: string): Promise<void> {
    return this.enforce(password);
  }

  public async execute(input?: unknown): Promise<void> {
    return this.enforce(this.extractPassword(input));
  }
}
