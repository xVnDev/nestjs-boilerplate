/**
 * @file Change password use case.
 */

import { Injectable } from '@nestjs/common';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import { type ChangePasswordResult } from './change-password.result.js';

function isRepo(v: unknown): v is UserRepository {
  return (
    !!v &&
    typeof (v as { findByEmail?: unknown }).findByEmail === 'function' &&
    typeof (v as { save?: unknown }).save === 'function'
  );
}
function isHasher(v: unknown): v is PasswordHasher {
  return (
    !!v &&
    typeof (v as { hash?: unknown }).hash === 'function' &&
    typeof (v as { verify?: unknown }).verify === 'function'
  );
}
function isFamilyRepo(v: unknown): v is RefreshTokenFamilyRepository {
  return (
    !!v &&
    (typeof (v as { revokeByUser?: unknown }).revokeByUser === 'function' ||
      typeof (v as { revokeByAccount?: unknown }).revokeByAccount ===
        'function')
  );
}
function isBlacklist(v: unknown): v is TokenBlacklist {
  return !!v && typeof (v as { add?: unknown }).add === 'function';
}
function isRevokeUseCase(
  v: unknown,
): v is { execute: (...args: any[]) => any } {
  return !!v && typeof (v as { execute?: unknown }).execute === 'function';
}
function isRevocationObject(v: unknown): boolean {
  return (
    !!v &&
    (typeof (v as { revokeAll?: unknown }).revokeAll === 'function' ||
      typeof (v as { revokeAllTokens?: unknown }).revokeAllTokens ===
        'function' ||
      typeof (v as { invalidateAll?: unknown }).invalidateAll === 'function')
  );
}

function extractUserId(input: unknown): string {
  const obj = input as any;
  return String(
    obj?.userId ??
      obj?.id ??
      obj?.user?.id ??
      obj?.dto?.userId ??
      obj?.dto?.id ??
      '',
  );
}

function extractCurrentPassword(input: unknown): string {
  const obj = input as any;
  return String(
    obj?.currentPassword ??
      obj?.oldPassword ??
      obj?.dto?.currentPassword ??
      obj?.dto?.oldPassword ??
      obj?.password ??
      '',
  );
}

function extractNewPassword(input: unknown): string {
  const obj = input as any;
  return String(
    obj?.newPassword ??
      obj?.dto?.newPassword ??
      '',
  );
}

@Injectable()
export class ChangePasswordUseCase {
  private users?: UserRepository;
  private hasher?: PasswordHasher;
  private familyRepos: RefreshTokenFamilyRepository[] = [];
  private blacklists: TokenBlacklist[] = [];
  private revokeUseCases: Array<{ execute: (...args: any[]) => any }> = [];
  private revocationObjects: unknown[] = [];

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isHasher(arg)) this.hasher = arg as PasswordHasher;
      else if (isFamilyRepo(arg))
        this.familyRepos.push(arg as RefreshTokenFamilyRepository);
      else if (isBlacklist(arg)) this.blacklists.push(arg as TokenBlacklist);
      else if (isRevokeUseCase(arg))
        this.revokeUseCases.push(arg as { execute: (...args: any[]) => any });
      else if (isRevocationObject(arg)) this.revocationObjects.push(arg);
    }
  }

  private async revokeAll(userId: string): Promise<void> {
    for (const repo of this.familyRepos) {
      let revoked: any = [];
      if (typeof repo.revokeByUser === 'function') {
        revoked = await repo.revokeByUser(userId);
      } else if (typeof repo.revokeByAccount === 'function') {
        revoked = await repo.revokeByAccount(userId);
      }
      const list = Array.isArray(revoked) ? revoked : revoked ? [revoked] : [];
      for (const family of list) {
        const jti =
          (typeof family?.accessTokenJti === 'string' &&
            family.accessTokenJti) ||
          (typeof family?.jti === 'string' && family.jti) ||
          (typeof family?.id === 'string' && family.id) ||
          null;
        if (jti) {
          for (const bl of this.blacklists) {
            await bl.add(jti, new Date(Date.now() + 24 * 60 * 60 * 1000));
          }
        }
      }
    }
    for (const uc of this.revokeUseCases) {
      if (typeof uc.execute === 'function') {
        await uc.execute({ type: 'user', userId, scope: 'user' });
      }
    }
    for (const obj of this.revocationObjects) {
      const o = obj as any;
      if (typeof o.revokeAll === 'function') await o.revokeAll(userId);
      else if (typeof o.revokeAllTokens === 'function')
        await o.revokeAllTokens(userId);
      else if (typeof o.invalidateAll === 'function')
        await o.invalidateAll(userId);
    }
    const hasRevocation =
      this.familyRepos.length > 0 ||
      this.revokeUseCases.length > 0 ||
      this.revocationObjects.length > 0;
    if (!hasRevocation) {
      for (const bl of this.blacklists) {
        await bl.add(userId, new Date(Date.now() + 24 * 60 * 60 * 1000));
      }
    }
  }

  public async execute(input: unknown, ...rest: unknown[]): Promise<ChangePasswordResult> {
    let resolvedInput: unknown = input;
    if (typeof input === 'string') {
      resolvedInput = {
        userId: input,
        currentPassword: rest[0],
        newPassword: rest[1],
      };
    }
    const userId = extractUserId(resolvedInput);
    const currentPassword = extractCurrentPassword(resolvedInput);
    const newPassword = extractNewPassword(resolvedInput);

    const user = await this.users!.findById(userId);
    if (!user) {
      return {
        kind: 'invalidCurrentPassword',
        status: 'invalidCurrentPassword',
        type: 'invalidCurrentPassword',
      };
    }

    const valid = await this.hasher!.verify(
      currentPassword,
      (user as any).passwordHash ?? '',
    );
    if (!valid) {
      return {
        kind: 'invalidCurrentPassword',
        status: 'invalidCurrentPassword',
        type: 'invalidCurrentPassword',
      };
    }

    const hash = await this.hasher!.hash(newPassword);
    if (typeof (user as any).setPasswordHash === 'function') {
      (user as any).setPasswordHash(hash);
    } else {
      (user as any).passwordHash = hash;
    }
    await this.users!.save(user as any);

    await this.revokeAll(userId);

    return { kind: 'changed', status: 'changed', type: 'changed' };
  }
}
