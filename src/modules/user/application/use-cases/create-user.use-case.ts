/**
 * @file Create user use case.
 */

import { Inject, Injectable } from '@nestjs/common';
import {
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../../../shared/ports/tokens.js';
import type { PasswordHasher } from '../../../shared/ports/password-hasher.port.js';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import { User } from '../../domain/entities/user.entity.js';
import { Sub } from '../../domain/value-objects/sub.vo.js';
import { UserUniquenessService } from '../../domain/services/user-uniqueness.service.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { randomUUID } from 'node:crypto';

@Injectable()
export class CreateUserUseCase {
  private readonly hasher: PasswordHasher;
  private readonly repository: UserRepository;
  private readonly policy: any;

  public constructor(
    hasher: PasswordHasher,
    repository: UserRepository,
    policy?: any,
  ) {
    this.hasher = hasher;
    this.repository = repository;
    this.policy = policy;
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

  public async execute(dto: any): Promise<User> {
    await this.enforcePolicy(dto.password);

    const id = randomUUID();
    const sub = dto.sub ? new Sub(dto.sub) : Sub.fromLocal(id);
    const passwordHash = await this.hasher.hash(dto.password);
    const user = User.createLocal({
      id,
      sub,
      email: dto.email,
      passwordHash,
      isActive: dto.isActive ?? true,
    });
    UserUniquenessService.assertUnique([user]);
    return this.repository.save(user);
  }
}
