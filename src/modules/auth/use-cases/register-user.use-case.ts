/**
 * @file Register user use case.
 */

import { Injectable } from '@nestjs/common';
import type { IdGenerator } from '../../shared/ports/id-generator.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import { User } from '../../user/domain/entities/user.entity.js';
import { Sub } from '../../user/domain/value-objects/sub.vo.js';
import type { RegisterUserResult } from './register-user.result.js';
import { ValidationDomainError } from '../../shared/domain/domain-error.js';

function isHasher(v: unknown): v is PasswordHasher {
  return !!v && typeof (v as { hash?: unknown }).hash === 'function';
}

function isRepo(v: unknown): v is UserRepository {
  return (
    !!v && typeof (v as { findByEmail?: unknown }).findByEmail === 'function'
  );
}
function isIdGen(v: unknown): v is IdGenerator {
  return !!v && typeof (v as { next?: unknown }).next === 'function';
}
function isPolicy(v: unknown): boolean {
  const o = v as any;
  return !!v && (typeof o.check === 'function' || typeof o.enforce === 'function' || typeof o.execute === 'function');
}

@Injectable()
export class RegisterUserUseCase {
  private users!: UserRepository;
  private hasher!: PasswordHasher;
  private idGenerator!: IdGenerator;
  private policy: any;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isHasher(arg)) this.hasher = arg as PasswordHasher;
      else if (isIdGen(arg)) this.idGenerator = arg as IdGenerator;
      else if (isPolicy(arg)) this.policy = arg;
    }
  }

  // NestJS DI constructor support
  public static fromTokens(
    users: UserRepository,
    hasher: PasswordHasher,
    idGenerator: IdGenerator,
  ): RegisterUserUseCase {
    return new RegisterUserUseCase(users, hasher, idGenerator);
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

  public async execute(input: any): Promise<RegisterUserResult> {
    const email = String(input?.email ?? input?.dto?.email ?? '')
      .trim()
      .toLowerCase();
    const password = String(input?.password ?? input?.dto?.password ?? '');

    await this.enforcePolicy(password);

    const existing = await this.users.findByEmail(email);
    if (existing) {
      return {
        kind: 'duplicateEmail',
        status: 'duplicateEmail',
        type: 'duplicateEmail',
      };
    }

    const id = this.idGenerator.next();
    const sub = Sub.fromLocal(id);
    const passwordHash = await this.hasher.hash(password);

    const user = User.createLocal({
      id,
      sub,
      email,
      passwordHash,
      isActive: true,
      emailVerified: false,
    });
    const saved = await this.users.save(user);
    return {
      kind: 'created',
      status: 'created',
      type: 'created',
      user: saved ?? user,
    };
  }
}
