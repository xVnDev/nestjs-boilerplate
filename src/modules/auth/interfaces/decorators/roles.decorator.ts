/**
 * @file Roles decorator.
 */

import { SetMetadata } from '@nestjs/common';
import { Role } from '../../domain/value-objects/role.vo.js';

/** Metadata key under which required roles are stored. */
export const ROLES_KEY = 'roles';

/** Declares the roles required to access a route. */
export const Roles = (...roles: Array<Role | string>) => {
  for (const role of roles) {
    if (role instanceof Role) continue;
    // Validate string literals against the Role value object.
    const validated = new Role(role as any);
    // Consume the constructed instance so the validation side effect is not a
    // discarded object instantiation (SonarCloud S1848).
    void validated.value;
  }
  return SetMetadata(ROLES_KEY, roles);
};
