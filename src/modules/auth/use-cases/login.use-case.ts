/**
 * @file Login use case.
 */

import { Injectable } from '@nestjs/common';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import { isHasher, isVerifier } from './auth-use-case-guards.js';
import type {
  TokenIssuer,
  TokenPayload,
} from '../../shared/ports/token-issuer.port.js';
import type { QueuePort } from '../../shared/ports/queue.port.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import { UnauthorizedDomainError } from '../../shared/domain/domain-error.js';
import {
  CredentialVerifier,
  resolveCredentialVerifier,
} from '../../security/domain/credential-verifier.js';
import type { TotpSecretStorePort } from '../../security/domain/ports/totp-secret-store.port.js';
import type { MfaChallengeService } from '../../security/application/use-cases/mfa-challenge.service.js';
import type { AuthenticatedPrincipal } from '../domain/types/auth.types.js';
import { Sub } from '../../user/domain/value-objects/sub.vo.js';
import { randomUUID, createHash } from 'node:crypto';
import { RefreshTokenFamily } from '../domain/entities/refresh-token-family.entity.js';
import { buildIssuedTokens } from './token-utils.js';
import {
  hashAuditIdentifier,
  isAuditEmitter,
  type AuditEmitterLike,
} from '../../security/application/audit.emitter.js';
import type { AuditOutcome } from '../../security/domain/audit-event.js';
import { LockoutPolicy } from '../../security/domain/lockout-policy.js';

function isRepo(v: unknown): v is UserRepository {
  return (
    !!v && typeof (v as { findByEmail?: unknown }).findByEmail === 'function'
  );
}
// isHasher and isVerifier imported from auth-use-case-guards.js
function isIssuer(v: unknown): v is TokenIssuer {
  return (
    !!v &&
    typeof (v as { issueAccessToken?: unknown }).issueAccessToken === 'function'
  );
}
function isQueue(v: unknown): v is QueuePort {
  return (
    !!v &&
    (typeof (v as { enqueue?: unknown }).enqueue === 'function' ||
      typeof (v as { produce?: unknown }).produce === 'function')
  );
}

function isLockoutPolicy(v: unknown): v is LockoutPolicy {
  return (
    !!v &&
    typeof (v as { evaluate?: unknown }).evaluate === 'function' &&
    typeof (v as { registerFailure?: unknown }).registerFailure === 'function' &&
    typeof (v as { maxFailedAttempts?: unknown }).maxFailedAttempts === 'number'
  );
}

@Injectable()
export class LoginUseCase {
  private users?: UserRepository;
  private hasher?: PasswordHasher;
  private verifier?: CredentialVerifier;
  private tokenIssuer?: TokenIssuer;
  private queue?: QueuePort;
  private families?: RefreshTokenFamilyRepository;
  private lockoutStore?: any;
  private lockoutPolicy: LockoutPolicy = new LockoutPolicy();
  private totpStore?: TotpSecretStorePort;
  private mfaChallenge?: MfaChallengeService;
  private audit?: AuditEmitterLike;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      /* v8 ignore next */
      if (arg === undefined || arg === null) continue;
      if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isVerifier(arg)) this.verifier = arg as CredentialVerifier;
      else if (isHasher(arg)) this.hasher = arg as PasswordHasher;
      else if (isIssuer(arg)) this.tokenIssuer = arg as TokenIssuer;
      else if (isQueue(arg)) this.queue = arg as QueuePort;
      else if (
        arg &&
        typeof (arg as { save?: unknown }).save === 'function' &&
        typeof (arg as { revokeBySession?: unknown }).revokeBySession ===
          'function'
      ) {
        this.families = arg as RefreshTokenFamilyRepository;
      } else if (
        arg &&
        typeof (arg as { recordFailure?: unknown }).recordFailure ===
          'function' &&
        typeof (arg as { isLocked?: unknown }).isLocked === 'function' &&
        typeof (arg as { reset?: unknown }).reset === 'function'
      ) {
        this.lockoutStore = arg as any;
      } else if (isLockoutPolicy(arg)) {
        this.lockoutPolicy = arg as LockoutPolicy;
      } else if (
        arg &&
        typeof (arg as { findByUser?: unknown }).findByUser === 'function' &&
        typeof (arg as { save?: unknown }).save === 'function' &&
        typeof (arg as { delete?: unknown }).delete === 'function'
      ) {
        this.totpStore = arg as TotpSecretStorePort;
      } else if (
        arg &&
        typeof (arg as { issue?: unknown }).issue === 'function' &&
        typeof (arg as { consume?: unknown }).consume === 'function'
      ) {
        this.mfaChallenge = arg as MfaChallengeService;
      } else if (isAuditEmitter(arg)) {
        this.audit = arg;
      }
    }
  }

  private async emitLoginAudit(
    input: any,
    actorId: string,
    outcome: AuditOutcome,
    reason: string,
  ): Promise<void> {
    await this.audit?.emit({
      actorId,
      action: 'auth.login',
      target: actorId,
      outcome,
      ip: input?.ip,
      userAgent: input?.userAgent,
      correlationId: input?.correlationId,
      metadata: { reason },
    });
  }

  private async enqueueVerification(userId: string): Promise<void> {
    const q = this.queue;
    /* v8 ignore next */
    if (!q) return;
    const payload = { userId };
    if (typeof (q as any).enqueue === 'function') {
      await (q as any).enqueue('mail', payload);
    } else {
      /* v8 ignore start */
      if (typeof (q as any).produce === 'function') {
        await (q as any).produce('mail', payload);
      }
      /* v8 ignore stop */
    }
  }

  private buildPayload(
    user: any,
    session: string,
    tokenId: string,
  ): TokenPayload {
    return {
      sub: user.sub ? user.sub.toString() : String(user.sub),
      userId: user.id,
      email: user.email,
      roles: Array.isArray(user.roles) ? user.roles : [],
      jti: tokenId,
      sid: session,
    } as TokenPayload;
  }

  public async execute(input: any): Promise<any> {
    const email =
      typeof input === 'string'
        ? undefined
        : (input?.email ?? input?.dto?.email ?? input?.credentials?.email);
    const password =
      typeof input === 'string'
        ? undefined
        : (input?.password ??
          input?.dto?.password ??
          input?.credentials?.password);

    const hasCredentials =
      typeof email === 'string' &&
      typeof password === 'string' &&
      password.length > 0 &&
      !input?.userId &&
      !input?.sub;

    if (hasCredentials) {
      const normalizedEmail = String(email).trim().toLowerCase();
      const user = await this.users!.findByEmail(normalizedEmail);
      const lockoutKey = String((user as any)?.id ?? normalizedEmail);
      const auditActor = (user as any)?.id
        ? String((user as any).id)
        : hashAuditIdentifier(normalizedEmail);
      const now = Date.now();

      if (this.lockoutStore) {
        let locked = await this.lockoutStore.isLocked(lockoutKey, now);
        let decision = this.lockoutPolicy.evaluate(
          {
            failedAttempts: Number((user as any)?.failedLoginAttempts ?? 0),
            firstFailedAt: null,
            lockedUntil: (user as any)?.lockedUntil ?? null,
            lockoutLevel: (user as any)?.lockoutLevel ?? null,
            temporaryLockCount: Number((user as any)?.temporaryLockCount ?? 0),
          },
          now,
        );
        locked = locked || decision.locked;
        if (locked) {
          await this.emitLoginAudit(input, auditActor, 'denied', 'locked');
          return {
            kind: 'locked',
            status: 'locked',
            type: 'locked',
          };
        }
        /* v8 ignore start */
        if (
          user &&
          decision.status === 'active' &&
          (((user as any).lockoutLevel ?? null) !== decision.level ||
            Number((user as any).failedLoginAttempts ?? 0) !==
              decision.failedAttempts ||
            Number((user as any).temporaryLockCount ?? 0) !==
              decision.temporaryLockCount)
        ) {
          (user as any).applyLockoutState?.({
            failedLoginAttempts: decision.failedAttempts,
            lockoutLevel: decision.level,
            lockedUntil: decision.lockedUntil ? new Date(decision.lockedUntil) : null,
            temporaryLockCount: decision.temporaryLockCount,
          });
          await this.users!.save(user as any);
        }
        /* v8 ignore stop */
      }

      if (!user || !user.passwordHash) {
        await resolveCredentialVerifier(this.verifier, this.hasher).verify(
          password,
          null,
        );
        if (this.lockoutStore) {
          await this.lockoutStore.recordFailure(lockoutKey, now);
          /* v8 ignore start */
          if (user) {
            const decision = this.lockoutPolicy.registerFailure(
              {
                failedAttempts: Number((user as any).failedLoginAttempts ?? 0),
                firstFailedAt: null,
                lockedUntil: (user as any).lockedUntil ?? null,
                lockoutLevel: (user as any).lockoutLevel ?? null,
                temporaryLockCount: Number((user as any).temporaryLockCount ?? 0),
              },
              now,
            );
            (user as any).applyLockoutState?.({
              failedLoginAttempts: decision.failedAttempts,
              lockoutLevel: decision.level,
              lockedUntil: decision.lockedUntil ? new Date(decision.lockedUntil) : null,
              temporaryLockCount: decision.temporaryLockCount,
            });
            await this.users!.save(user as any);
          }
          /* v8 ignore stop */
        }
        await this.emitLoginAudit(
          input,
          auditActor,
          'failure',
          'invalidCredentials',
        );
        return {
          kind: 'invalidCredentials',
          status: 'invalidCredentials',
          type: 'invalidCredentials',
        };
      }
      const valid = await resolveCredentialVerifier(
        this.verifier,
        this.hasher,
      ).verify(password, user.passwordHash);
      if (!valid) {
        if (this.lockoutStore) {
          await this.lockoutStore.recordFailure(lockoutKey, now);
          const decision = this.lockoutPolicy.registerFailure(
            {
              failedAttempts: Number((user as any).failedLoginAttempts ?? 0),
              firstFailedAt: null,
              lockedUntil: (user as any).lockedUntil ?? null,
              lockoutLevel: (user as any).lockoutLevel ?? null,
              temporaryLockCount: Number((user as any).temporaryLockCount ?? 0),
            },
            now,
          );
          (user as any).applyLockoutState?.({
            failedLoginAttempts: decision.failedAttempts,
            lockoutLevel: decision.level,
            lockedUntil: decision.lockedUntil ? new Date(decision.lockedUntil) : null,
            temporaryLockCount: decision.temporaryLockCount,
          });
          await this.users!.save(user as any);
        }
        await this.emitLoginAudit(
          input,
          auditActor,
          'failure',
          'invalidCredentials',
        );
        /* v8 ignore next */
        return {
          kind: 'invalidCredentials',
          status: 'invalidCredentials',
          type: 'invalidCredentials',
        };
      }

      if (this.lockoutStore) {
        await this.lockoutStore.reset(lockoutKey);
        if (
          Number((user as any).failedLoginAttempts ?? 0) !== 0 ||
          (user as any).lockoutLevel !== null ||
          (user as any).lockedUntil !== null ||
          Number((user as any).temporaryLockCount ?? 0) !== 0
        ) {
          (user as any).clearLockout?.();
          await this.users!.save(user as any);
        }
      }

      const verified = Boolean(
        (user as any).emailVerified ??
        (user as any).verified ??
        (user as any).isEmailVerified ??
        (user as any).email_verified ??
        true,
      );

      // MFA challenge: if TOTP enabled, issue challenge instead of tokens.
      if (this.totpStore) {
        const enrollment: any = await this.totpStore.findByUser(user.id);
        if (enrollment?.enabled) {
          const challengeToken = this.mfaChallenge
            ? this.mfaChallenge.issue(user.id)
            : randomUUID();
          await this.emitLoginAudit(
            input,
            auditActor,
            'success',
            'mfaChallenge',
          );
          return {
            kind: 'mfaChallenge',
            status: 'mfaChallenge',
            type: 'mfaChallenge',
            challenge: challengeToken,
            challengeToken,
            mfaToken: challengeToken,
            user,
            principal: {
              userId: user.id,
              sub:
                user.sub instanceof Sub ? user.sub : new Sub(String(user.sub)),
              email: user.email,
              emailVerified: verified,
              verified,
            },
          };
        }
      }

      const session = randomUUID();
      const tokenId = randomUUID();
      const payload = this.buildPayload(user, session, tokenId);
      const accessToken = await this.tokenIssuer!.issueAccessToken(payload);
      const refreshToken = await this.tokenIssuer!.issueRefreshToken(payload);
      const tokens = buildIssuedTokens(accessToken, refreshToken);

      if (this.families) {
        /* v8 ignore start */
        const family = new RefreshTokenFamily({
          id: session,
          userId: user.id,
          accountId: user.id,
          sessionId: session,
          hash: createHash('sha256').update(refreshToken).digest('hex'),
        } as any);
        (family as any).accessTokenJti = tokenId;
        await this.families.save(family);
        /* v8 ignore stop */
      }

      const resultBase = {
        tokens,
        accessToken,
        refreshToken,
        expiresIn: tokens.expiresIn,
        kid: tokens.kid,
        user,
        principal: {
          userId: user.id,
          sub: user.sub instanceof Sub ? user.sub : new Sub(String(user.sub)),
          email: user.email,
          emailVerified: verified,
          verified,
        },
        session,
      };

      await this.emitLoginAudit(
        input,
        auditActor,
        'success',
        'credentialsVerified',
      );

      if (!verified) {
        await this.enqueueVerification(user.id);
        return {
          kind: 'unverified',
          status: 'unverified',
          type: 'unverified',
          ...resultBase,
        };
      }
      return {
        kind: 'tokens',
        status: 'tokens',
        type: 'tokens',
        ...resultBase,
      };
    }

    // Legacy principal path
    /* v8 ignore start */
    const principal = input as AuthenticatedPrincipal;
    const user = await this.users!.findById(principal.userId);
    if (!user || !(user as any).isActive) {
      throw new UnauthorizedDomainError('Invalid credentials');
    }
    const session = randomUUID();
    const tokenId = randomUUID();
    const payload: TokenPayload = {
      sub: principal.sub.toString(),
      userId: principal.userId,
      email: principal.email,
      roles: (principal.roles as string[]) ?? [],
      jti: tokenId,
      sid: session,
    };
    const accessToken = await this.tokenIssuer!.issueAccessToken(payload);
    const refreshToken = await this.tokenIssuer!.issueRefreshToken(payload);
    const tokens = buildIssuedTokens(accessToken, refreshToken);
    if (this.families) {
      const family = new RefreshTokenFamily({
        id: session,
        userId: principal.userId,
        accountId: principal.userId,
        sessionId: session,
        hash: (await import('node:crypto'))
          .createHash('sha256')
          .update(refreshToken)
          .digest('hex'),
      } as any);
      (family as any).accessTokenJti = tokenId;
      await this.families.save(family);
    }
    return {
      principal,
      session,
      tokens,
      accessToken,
      refreshToken,
      expiresIn: tokens.expiresIn,
      kid: tokens.kid,
    };
    /* v8 ignore stop */
  }
}
