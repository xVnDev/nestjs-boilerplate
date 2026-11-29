/**
 * @file Reset password use case.
 */

import { Injectable } from '@nestjs/common';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import type { PasswordResetTokenPort } from '../../shared/ports/password-reset-token/password-reset-token.port.js';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import { type ResetPasswordResult } from './reset-password.result.js';
import { ValidationDomainError } from '../../shared/domain/domain-error.js';
import { revokeAllTokens } from './revoke-all-tokens.js';
import {
  isRepo,
  isFamilyRepo,
  isBlacklist,
  isRevokeUseCase,
  isRevocationObject,
} from './auth-use-case-guards.js';

function isHasher(v: unknown): v is PasswordHasher {
  return !!v && typeof (v as { hash?: unknown }).hash === 'function';
}
function isPolicy(v: unknown): boolean {
  const o = v as any;
  return !!v && (typeof o.check === 'function' || typeof o.enforce === 'function' || typeof o.execute === 'function');
}
function isResetTokens(v: unknown): v is PasswordResetTokenPort {
  return (
    !!v &&
    typeof (v as { issue?: unknown }).issue === 'function' &&
    typeof (v as { consume?: unknown }).consume === 'function'
  );
}

@Injectable()
export class ResetPasswordUseCase {
  private users?: UserRepository;
  private hasher?: PasswordHasher;
  private resetTokens?: PasswordResetTokenPort;
  private policy: any;
  private familyRepos: RefreshTokenFamilyRepository[] = [];
  private blacklists: TokenBlacklist[] = [];
  private revokeUseCases: Array<{ execute: (...args: any[]) => any }> = [];
  private revocationObjects: unknown[] = [];

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isHasher(arg)) this.hasher = arg as PasswordHasher;
      else if (isResetTokens(arg))
        this.resetTokens = arg as PasswordResetTokenPort;
      else if (isFamilyRepo(arg))
        this.familyRepos.push(arg as RefreshTokenFamilyRepository);
      else if (isBlacklist(arg)) this.blacklists.push(arg as TokenBlacklist);
      else if (isRevokeUseCase(arg))
        this.revokeUseCases.push(arg as { execute: (...args: any[]) => any });
      else if (isRevocationObject(arg)) this.revocationObjects.push(arg);
      else if (isPolicy(arg)) this.policy = arg;
    }
  }

  private async enforcePolicy(password: string): Promise<void> {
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
      if (!res || !res.ok || (Array.isArray(res.reasons) && res.reasons.length > 0)) {
        throw new ValidationDomainError(
          `Password policy violation: ${(res?.reasons ?? []).join(', ')}`,
        );
      }
    }
  }

  public async execute(input: unknown): Promise<ResetPasswordResult> {
    const token = String(
      (input as any)?.token ?? (input as any)?.dto?.token ?? '',
    );
    const newPassword = String(
      (input as any)?.newPassword ?? (input as any)?.dto?.newPassword ?? '',
    );

    const userId = await this.resetTokens!.consume(token);
    if (!userId) {
      return {
        kind: 'invalidOrExpiredToken',
        status: 'invalidOrExpiredToken',
        type: 'invalidOrExpiredToken',
      };
    }

    const user = await this.users!.findById(userId);
    if (!user) {
      return {
        kind: 'invalidOrExpiredToken',
        status: 'invalidOrExpiredToken',
        type: 'invalidOrExpiredToken',
      };
    }

    await this.enforcePolicy(newPassword);

    const hash = await this.hasher!.hash(newPassword);
    (user as any).setPasswordHash?.(hash);
    (user as any).passwordHash = hash;
    await this.users!.save(user as any);

    await revokeAllTokens(
      userId,
      this.familyRepos,
      this.blacklists,
      this.revokeUseCases,
      this.revocationObjects,
    );

    return { kind: 'success', status: 'success', type: 'success' };
  }
}
