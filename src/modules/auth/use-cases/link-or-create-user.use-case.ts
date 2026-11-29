/**
 * @file Link-or-create user use case implementing the verified-email merge gate.
 */

import { ConflictDomainError } from '../../shared/domain/domain-error.js';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import type { StandardProfile } from '../domain/oauth2/standard-profile.js';
import { Sub } from '../../user/domain/value-objects/sub.vo.js';
import { User } from '../../user/domain/entities/user.entity.js';

export class LinkOrCreateUserUseCase {
  public constructor(private readonly users: UserRepository) {}

  public async execute(profile: StandardProfile): Promise<User> {
    const sub = new Sub(profile.sub);

    const bySub = await this.users.findBySub(sub);
    if (bySub) {
      return bySub;
    }

    if (profile.emailVerified && profile.email) {
      const byEmail = await this.users.findByEmail(profile.email);
      if (byEmail) {
        const linked = await this.users.linkExternalIdentity(
          byEmail.id,
          sub,
          profile.provider,
        );
        return linked ?? byEmail;
      }
    }

    if (profile.email) {
      const existingByEmail = await this.users.findByEmail(profile.email);
      if (existingByEmail) {
        throw new ConflictDomainError('Duplicate email detected');
      }
    }

    const created = User.createFederated({
      id: sub.toString(),
      sub,
      email: profile.email,
      passwordHash: null,
      isActive: true,
    });
    // ensure id unique? Use id from sub; repository enforces uniqueness.
    const saved = await this.users.save(created);
    return saved;
  }

  public async run(profile: StandardProfile): Promise<User> {
    return this.execute(profile);
  }

  public async linkOrCreate(profile: StandardProfile): Promise<User> {
    return this.execute(profile);
  }
}
