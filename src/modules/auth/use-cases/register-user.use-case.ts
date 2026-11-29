/**
 * @file Register user use case.
 */

import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  ID_GENERATOR,
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../../shared/ports/tokens.js';
import type { IdGenerator } from '../../shared/ports/id-generator.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import { User } from '../../user/domain/entities/user.entity.js';
import { Sub } from '../../user/domain/value-objects/sub.vo.js';
import type { RegisterUserResult } from './register-user.result.js';

function isRepo(v: unknown): v is UserRepository {
  return !!v && typeof (v as { findByEmail?: unknown }).findByEmail === 'function';
}
function isHasher(v: unknown): v is PasswordHasher {
  return !!v && typeof (v as { hash?: unknown }).hash === 'function';
}
function isIdGen(v: unknown): v is IdGenerator {
  return !!v && typeof (v as { next?: unknown }).next === 'function';
}

@Injectable()
export class RegisterUserUseCase {
  private users!: UserRepository;
  private hasher!: PasswordHasher;
  private idGenerator!: IdGenerator;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isHasher(arg)) this.hasher = arg as PasswordHasher;
      else if (isIdGen(arg)) this.idGenerator = arg as IdGenerator;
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
    const email = String(input?.email ?? input?.dto?.email ?? '').trim().toLowerCase();
    const password = String(input?.password ?? input?.dto?.password ?? '');

    const existing = await this.users.findByEmail(email);
    if (existing) {
      return { kind: 'duplicateEmail', status: 'duplicateEmail', type: 'duplicateEmail' };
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
