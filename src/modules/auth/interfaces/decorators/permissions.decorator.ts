/**
 * @file Permissions decorator.
 */

import { SetMetadata } from '@nestjs/common';
import { Permission } from '../../domain/value-objects/permission.vo.js';

/** Metadata key under which required permissions are stored. */
export const PERMISSIONS_KEY = 'permissions';

/** Declares the permissions required to access a route. */
export const RequirePermissions = (...permissions: Array<Permission | string>) => {
  for (const permission of permissions) {
    if (permission instanceof Permission) continue;
    // Validate string literals against the Permission value object.
    new Permission(permission as any);
  }
  return SetMetadata(PERMISSIONS_KEY, permissions);
};