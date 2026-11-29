import { describe, expect, it } from 'vitest';
import { Role } from '../value-objects/role.vo.js';
import { Permission } from '../value-objects/permission.vo.js';
import { RolePermissionService } from './role-permission.service.js';

describe('RolePermissionService', () => {
  it('allows admin role set', () => {
    expect(RolePermissionService.satisfies(['admin'], ['admin'])).toBe(true);
  });

  it('denies missing role', () => {
    expect(RolePermissionService.satisfies(['user'], ['admin'])).toBe(false);
  });

  it('checks permissions', () => {
    expect(RolePermissionService.satisfies(['admin'], [], ['user:write'])).toBe(true);
    expect(RolePermissionService.satisfies(['user'], [], ['user:write'])).toBe(false);
  });

  it('no requirements passes', () => {
    expect(RolePermissionService.satisfies(['user'], [], [])).toBe(true);
  });

  it('works with Role instances', () => {
    const admin = Role.admin();
    expect(RolePermissionService.satisfies([admin], [new Role('admin')])).toBe(true);
  });

  it('admin satisfies user route requirement', () => {
    expect(RolePermissionService.satisfies(['admin'], ['user'])).toBe(true);
  });

  it('user does not satisfy admin requirement', () => {
    expect(RolePermissionService.satisfies(['user'], ['admin'])).toBe(false);
  });

  it('multiple required roles use any semantics', () => {
    expect(RolePermissionService.satisfies(['user'], ['admin', 'user'])).toBe(true);
    expect(RolePermissionService.satisfies(['user'], ['admin', 'moderator' as any])).toBe(false);
  });

  it('permission checks require all', () => {
    expect(
      RolePermissionService.satisfies(['admin'], [], ['user:read', 'user:write']),
    ).toBe(true);
    expect(
      RolePermissionService.satisfies(['admin'], [], ['user:read', 'user:delete', 'nope']),
    ).toBe(false);
  });

  it('works with object input', () => {
    expect(
      RolePermissionService.satisfies({
        userRoles: ['admin'],
        requiredRoles: ['admin'],
        requiredPermissions: ['user:read'],
      }),
    ).toBe(true);
  });

  it('hasPermission and hasAllRoles helpers', () => {
    expect(RolePermissionService.hasPermission(['admin'], 'user:write')).toBe(true);
    expect(RolePermissionService.hasAllRoles(['admin'], ['user'])).toBe(true);
    expect(RolePermissionService.hasRequiredPermissions(['user'], ['user:read'])).toBe(true);
  });
});