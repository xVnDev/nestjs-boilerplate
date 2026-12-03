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
import { revokeAllTokens } from './revoke-all-tokens.js';
import { PasswordPolicyProtectedUseCase } from './password-policy-protected.use-case.js';
import {
  hashAuditIdentifier,
  isAuditEmitter,
  type AuditEmitterLike,
} from '../../security/application/audit.emitter.js';
import type { AuditOutcome } from '../../security/domain/audit-event.js';
import {
  isRepo,
  isFamilyRepo,
  isBlacklist,
  isRevokeUseCase,
  isRevocationObject,
  isHasher,
  isPolicy,
  isResetTokens,
} from './auth-use-case-guards.js';

@Injectable()
export class ResetPasswordUseCase extends PasswordPolicyProtectedUseCase {
  private users?: UserRepository;
  private hasher?: PasswordHasher;
  private resetTokens?: PasswordResetTokenPort;
  private familyRepos: RefreshTokenFamilyRepository[] = [];
  private blacklists: TokenBlacklist[] = [];
  private revokeUseCases: Array<{ execute: (...args: any[]) => any }> = [];
  private revocationObjects: unknown[] = [];
  private audit?: AuditEmitterLike;

  public constructor(...args: unknown[]) {
    super();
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
      else if (isAuditEmitter(arg)) this.audit = arg;
    }
  }

  private async emitResetAudit(
    input: any,
    actorId: string,
    outcome: AuditOutcome,
    reason: string,
  ): Promise<void> {
    await this.audit?.emit({
      actorId,
      action: 'auth.password.reset',
      target: actorId,
      outcome,
      ip: input?.ip,
      userAgent: input?.userAgent,
      correlationId: input?.correlationId,
      metadata: { reason },
    });
  }

  public async execute(input: unknown): Promise<ResetPasswordResult> {
    const token = String(
      (input as any)?.token ?? (input as any)?.dto?.token ?? '',
    );
    const newPassword = String(
      (input as any)?.newPassword ?? (input as any)?.dto?.newPassword ?? '',
    );

    const tokenActor = hashAuditIdentifier(token);
    const userId = await this.resetTokens!.consume(token);
    if (!userId) {
      await this.emitResetAudit(
        input,
        tokenActor,
        'failure',
        'invalidOrExpiredToken',
      );
      return {
        kind: 'invalidOrExpiredToken',
        status: 'invalidOrExpiredToken',
        type: 'invalidOrExpiredToken',
      };
    }

    const user = await this.users!.findById(userId);
    if (!user) {
      await this.emitResetAudit(
        input,
        hashAuditIdentifier(userId),
        'failure',
        'unknownUser',
      );
      return {
        kind: 'invalidOrExpiredToken',
        status: 'invalidOrExpiredToken',
        type: 'invalidOrExpiredToken',
      };
    }

    await this.enforcePasswordPolicy(newPassword);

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

    await this.emitResetAudit(
      input,
      String(userId),
      'success',
      'passwordReset',
    );

    return { kind: 'success', status: 'success', type: 'success' };
  }
}
