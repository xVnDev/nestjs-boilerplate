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
});