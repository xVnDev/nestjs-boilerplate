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

import {
  isHasher,
  isPolicy,
} from './auth-use-case-guards.js';

import { PasswordPolicyProtectedUseCase } from './password-policy-protected.use-case.js';

function isRepo(v: unknown): v is UserRepository {
  return (
    !!v && typeof (v as { findByEmail?: unknown }).findByEmail === 'function'
  );
}
function isIdGen(v: unknown): v is IdGenerator {
  return !!v && typeof (v as { next?: unknown }).next === 'function';
}

@Injectable()
export class RegisterUserUseCase extends PasswordPolicyProtectedUseCase {
  private users!: UserRepository;
  private hasher!: PasswordHasher;
  private idGenerator!: IdGenerator;

  public constructor(...args: unknown[]) {
    super();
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

  public async execute(input: any): Promise<RegisterUserResult> {
    const email = String(input?.email ?? input?.dto?.email ?? '')
      .trim()
      .toLowerCase();
    const password = String(input?.password ?? input?.dto?.password ?? '');

    await this.enforcePasswordPolicy(password);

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
