/**
 * @file Change password use case.
 */

import { Injectable } from '@nestjs/common';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import { CredentialVerifier } from '../../security/domain/credential-verifier.js';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import type { RefreshTokenFamilyRepository } from '../../shared/ports/refresh-token-family-repository.port.js';
import { type ChangePasswordResult } from './change-password.result.js';
import { revokeAllTokens } from './revoke-all-tokens.js';
import {
  isRepo,
  isFamilyRepo,
  isBlacklist,
  isRevokeUseCase,
  isRevocationObject,
} from './auth-use-case-guards.js';

function isHasher(v: unknown): v is PasswordHasher {
  return (
    !!v &&
    typeof (v as { hash?: unknown }).hash === 'function' &&
    typeof (v as { verify?: unknown }).verify === 'function'
  );
}
function isVerifier(v: unknown): v is CredentialVerifier {
  const o = v as any;
  return (
    !!v &&
    typeof o.verify === 'function' &&
    typeof o.hash !== 'function' &&
    typeof o.issueAccessToken !== 'function' &&
    typeof o.enqueue !== 'function' &&
    typeof o.produce !== 'function' &&
    typeof o.findByEmail !== 'function'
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
  return String(obj?.newPassword ?? obj?.dto?.newPassword ?? '');
}

const INVALID_CURRENT_PASSWORD_RESULT: ChangePasswordResult = {
  kind: 'invalidCurrentPassword',
  status: 'invalidCurrentPassword',
  type: 'invalidCurrentPassword',
};

@Injectable()
export class ChangePasswordUseCase {
  private users?: UserRepository;
  private hasher?: PasswordHasher;
  private verifier?: CredentialVerifier;
  private familyRepos: RefreshTokenFamilyRepository[] = [];
  private blacklists: TokenBlacklist[] = [];
  private revokeUseCases: Array<{ execute: (...args: any[]) => any }> = [];
  private revocationObjects: unknown[] = [];

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isVerifier(arg)) this.verifier = arg as CredentialVerifier;
      else if (isHasher(arg)) this.hasher = arg as PasswordHasher;
      else if (isFamilyRepo(arg))
        this.familyRepos.push(arg as RefreshTokenFamilyRepository);
      else if (isBlacklist(arg)) this.blacklists.push(arg as TokenBlacklist);
      else if (isRevokeUseCase(arg))
        this.revokeUseCases.push(arg as { execute: (...args: any[]) => any });
      else if (isRevocationObject(arg)) this.revocationObjects.push(arg);
    }
  }

  private resolveVerifier(): CredentialVerifier {
    if (this.verifier) return this.verifier;
    if (this.hasher) return new CredentialVerifier(this.hasher);
    return new CredentialVerifier({
      hasher: {
        verify: async () => false,
        hash: async () => '',
        needsRehash: () => false,
      },
    } as any);
  }

  public async execute(
    input: unknown,
    ...rest: unknown[]
  ): Promise<ChangePasswordResult> {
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
      await this.resolveVerifier().verify(currentPassword, null);
      return INVALID_CURRENT_PASSWORD_RESULT;
    }

    const valid = await this.resolveVerifier().verify(
      currentPassword,
      (user as any).passwordHash ?? null,
    );
    if (!valid) {
      return INVALID_CURRENT_PASSWORD_RESULT;
    }

    const hash = await this.hasher!.hash(newPassword);
    if (typeof (user as any).setPasswordHash === 'function') {
      (user as any).setPasswordHash(hash);
    } else {
      (user as any).passwordHash = hash;
    }
    await this.users!.save(user as any);

    await revokeAllTokens(
      userId,
      this.familyRepos,
      this.blacklists,
      this.revokeUseCases,
      this.revocationObjects,
    );

    return { kind: 'changed', status: 'changed', type: 'changed' };
  }
}
