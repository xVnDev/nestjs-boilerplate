/**
 * @file Permissions decorator.
 */

import { SetMetadata } from '@nestjs/common';
import { Permission } from '../../domain/value-objects/permission.vo.js';

/** Metadata key under which required permissions are stored. */
export const PERMISSIONS_KEY = 'permissions';

/** Declares the permissions required to access a route. */
export const RequirePermissions = (
  ...permissions: Array<Permission | string>
) => {
  for (const permission of permissions) {
    if (permission instanceof Permission) continue;
    // Validate string literals against the Permission value object.
    const validated = new Permission(permission as any);
    // Consume the constructed instance so the validation side effect is not a
    // discarded object instantiation (SonarCloud S1848).
    void validated.value;
  }
  return SetMetadata(PERMISSIONS_KEY, permissions);
};
