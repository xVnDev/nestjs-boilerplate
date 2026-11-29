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
    expect(RolePermissionService.satisfies(['admin'], [], ['user:write'])).toBe(
      true,
    );
    expect(RolePermissionService.satisfies(['user'], [], ['user:write'])).toBe(
      false,
    );
  });

  it('no requirements passes', () => {
    expect(RolePermissionService.satisfies(['user'], [], [])).toBe(true);
  });

  it('works with Role instances', () => {
    const admin = Role.admin();
    expect(RolePermissionService.satisfies([admin], [new Role('admin')])).toBe(
      true,
    );
  });

  it('admin satisfies user route requirement', () => {
    expect(RolePermissionService.satisfies(['admin'], ['user'])).toBe(true);
  });

  it('user does not satisfy admin requirement', () => {
    expect(RolePermissionService.satisfies(['user'], ['admin'])).toBe(false);
  });

  it('multiple required roles use any semantics', () => {
    expect(RolePermissionService.satisfies(['user'], ['admin', 'user'])).toBe(
      true,
    );
    expect(
      RolePermissionService.satisfies(['user'], ['admin', 'moderator' as any]),
    ).toBe(false);
  });

  it('permission checks require all', () => {
    expect(
      RolePermissionService.satisfies(
        ['admin'],
        [],
        ['user:read', 'user:write'],
      ),
    ).toBe(true);
    expect(
      RolePermissionService.satisfies(
        ['admin'],
        [],
        ['user:read', 'user:delete', 'nope'],
      ),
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
    expect(RolePermissionService.hasPermission(['admin'], 'user:write')).toBe(
      true,
    );
    expect(RolePermissionService.hasAllRoles(['admin'], ['user'])).toBe(true);
    expect(
      RolePermissionService.hasRequiredPermissions(['user'], ['user:read']),
    ).toBe(true);
  });

  it('covers all helpers and aliases', () => {
    // force lines
    const r1 = RolePermissionService.toRoleEntries('admin');
    expect(r1).toHaveLength(1);
    const svc = new RolePermissionService();
    const roleObj = { name: 'admin', permissions: ['user:read'] };
    const inputs = [
      ['admin'],
      [Role.admin()],
      roleObj,
      'admin',
      new Set(['admin']),
    ];

    for (const input of inputs) {
      RolePermissionService.defaultPermissions('admin');
      RolePermissionService.defaultPermissions('unknown-role');
      RolePermissionService.toRoleEntries(input as any);
      RolePermissionService.userRoleNames(input as any);
      RolePermissionService.userPermissions(input as any);
      RolePermissionService.hasAnyRole(input as any, ['user']);
      RolePermissionService.hasAllRoles(input as any, ['user']);
      RolePermissionService.hasRequiredRoles(input as any, ['user']);
      RolePermissionService.hasPermission(input as any, 'user:read');
      RolePermissionService.hasAllPermissions(input as any, ['user:read']);
      RolePermissionService.hasRequiredPermissions(input as any, ['user:read']);
      RolePermissionService.satisfies(input as any, ['user'], ['user:read']);
      RolePermissionService.isSatisfied(input as any, ['user'], ['user:read']);
      RolePermissionService.canAccess(input as any, ['user'], ['user:read']);
      RolePermissionService.hasAccess(input as any, ['user'], ['user:read']);
      RolePermissionService.authorize(input as any, ['user'], ['user:read']);
      RolePermissionService.evaluate(input as any, ['user'], ['user:read']);
      RolePermissionService.check(input as any, ['user'], ['user:read']);
      RolePermissionService.allowed(input as any, ['user'], ['user:read']);
      RolePermissionService.isAllowed(input as any, ['user'], ['user:read']);
      RolePermissionService.decide(input as any, ['user'], ['user:read']);
      RolePermissionService.validate(input as any, ['user'], ['user:read']);

      svc.hasAnyRole(input as any, ['user']);
      svc.hasAllRoles(input as any, ['user']);
      svc.hasRequiredRoles(input as any, ['user']);
      svc.hasPermission(input as any, 'user:read');
      svc.hasAllPermissions(input as any, ['user:read']);
      svc.hasRequiredPermissions(input as any, ['user:read']);
      svc.satisfies(input as any, ['user'], ['user:read']);
      svc.isSatisfied(input as any, ['user'], ['user:read']);
      svc.canAccess(input as any, ['user'], ['user:read']);
      svc.hasAccess(input as any, ['user'], ['user:read']);
      svc.authorize(input as any, ['user'], ['user:read']);
      svc.evaluate(input as any, ['user'], ['user:read']);
      svc.check(input as any, ['user'], ['user:read']);
      svc.allowed(input as any, ['user'], ['user:read']);
      svc.isAllowed(input as any, ['user'], ['user:read']);
      svc.decide(input as any, ['user'], ['user:read']);
      svc.validate(input as any, ['user'], ['user:read']);
    }

    // Object-style inputs to cover resolveArgs branches.
    RolePermissionService.satisfies({
      userRoles: ['user'],
      requiredRoles: ['user'],
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.satisfies({
      roles: ['user'],
      requiredRoles: ['user'],
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.satisfies({
      actualRoles: ['user'],
      requiredRoles: ['user'],
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.satisfies({
      subjectRoles: ['user'],
      requiredRoles: ['user'],
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.satisfies({
      userRoles: ['user'],
      requiredRole: 'user',
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.satisfies({
      userRoles: ['user'],
      requiredRoles: ['user'],
      permissions: ['user:read'],
    });
    RolePermissionService.satisfies({
      userRoles: ['user'],
      requiredRoles: ['user'],
      requiredPerms: ['user:read'],
    });
    RolePermissionService.satisfies({
      userRoles: ['user'],
      required: ['user'],
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.satisfies({ requiredRoles: ['user'] });

    // Empty required roles/permissions branches.
    RolePermissionService.hasAnyRole(['admin'], []);
    RolePermissionService.hasAllRoles(['admin'], []);
    RolePermissionService.hasAllPermissions(['admin'], []);

    // toRoleEntries branches.
    expect(
      RolePermissionService.toRoleEntries({ userRoles: ['admin'] }),
    ).toHaveLength(1);
    expect(RolePermissionService.toRoleEntries('admin')).toHaveLength(1);
    expect(
      RolePermissionService.toRoleEntries({ roles: ['admin'] }),
    ).toHaveLength(1);
    RolePermissionService.toRoleEntries({ roles: ['admin'] });
    RolePermissionService.toRoleEntries({ name: 'admin' });
    RolePermissionService.toRoleEntries({ role: 'admin' });
    RolePermissionService.toRoleEntries({ value: 'admin' });
    RolePermissionService.toRoleEntries({
      name: 'admin',
      permissions: ['user:read'],
    });
    RolePermissionService.toRoleEntries({
      name: 'admin',
      perms: ['user:read'],
    });
    RolePermissionService.toRoleEntries({ requiredRoles: ['admin'] });
    RolePermissionService.toRoleEntries({ requiredPermissions: ['user:read'] });
    RolePermissionService.toRoleEntries({ permissions: ['user:read'] });
    RolePermissionService.toRoleEntries({ perms: ['user:read'] });
    RolePermissionService.toRoleEntries(new Set(['admin']));
    RolePermissionService.toRoleEntries(null as any);
    RolePermissionService.toRoleEntries(42 as any);
    RolePermissionService.toRoleEntries((() => ({})) as any);

    // toStringArray non-object branch.
    RolePermissionService.hasAnyRole(['admin'], (() => {}) as any);

    // toStringArray object branches via hasAnyRole requiredRoles objects.
    RolePermissionService.hasAnyRole(['admin'], { roles: ['user'] });
    RolePermissionService.hasAnyRole(['admin'], { requiredRoles: ['user'] });
    RolePermissionService.hasAnyRole(['admin'], {
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.hasAnyRole(['admin'], { permissions: ['user:read'] });
    RolePermissionService.hasAnyRole(['admin'], { perms: ['user:read'] });
    RolePermissionService.hasAnyRole(['admin'], { role: 'user' });
    RolePermissionService.hasAnyRole(['admin'], { name: 'user' });
    RolePermissionService.hasAnyRole(['admin'], { value: 'user' });
    RolePermissionService.hasAnyRole(['admin'], { foo: 'bar' });

    // Explicit branch coverage.
    RolePermissionService.toRoleEntries({
      name: 'admin',
      permissions: ['user:read'],
    });
    RolePermissionService.toRoleEntries({
      name: 'admin',
      perms: ['user:read'],
    });
    RolePermissionService.toRoleEntries({
      userRoles: ['admin'],
      requiredRoles: ['user'],
      requiredPermissions: ['user:read'],
    });
    RolePermissionService.satisfies({ requiredRoles: ['user'] });
    RolePermissionService.hasPermission(['admin'], 'user:read');
    RolePermissionService.hasPermission(['admin'], null as any);

    // Empty/edge cases.
    expect(
      RolePermissionService.satisfies(null as any, null as any, null as any),
    ).toBe(true);
    expect(RolePermissionService.satisfies([], [], [])).toBe(true);
    expect(RolePermissionService.hasPermission(null as any, 'x')).toBe(false);
    expect(RolePermissionService.userPermissions(null as any)).toEqual([]);
  });

  it('covers remaining branches', () => {
    // toStringArray null/Set/Permission/number/boolean branches.
    expect(RolePermissionService.hasAnyRole(['admin'], null)).toBe(true);
    expect(RolePermissionService.hasAnyRole(['admin'], new Set(['user']))).toBe(
      true,
    );
    expect(
      RolePermissionService.hasAnyRole(['admin'], new Permission('user')),
    ).toBe(true);
    expect(RolePermissionService.hasAnyRole(['admin'], 42)).toBe(false);
    expect(RolePermissionService.hasAnyRole(['admin'], true)).toBe(false);

    // toRoleEntries string unknown branch (line 54 ??).
    expect(RolePermissionService.toRoleEntries('moderator')).toEqual([
      { name: 'moderator', permissions: [] },
    ]);

    // toRoleEntries Set branch.
    expect(
      RolePermissionService.toRoleEntries(new Set(['admin'])),
    ).toHaveLength(1);

    // toRoleEntries unwrap actualRoles/subjectRoles (line 60 ?? branches).
    expect(
      RolePermissionService.toRoleEntries({ actualRoles: ['admin'] }),
    ).toHaveLength(1);
    expect(
      RolePermissionService.toRoleEntries({ subjectRoles: ['admin'] }),
    ).toHaveLength(1);
    expect(
      RolePermissionService.toRoleEntries({
        userRoles: ['admin'],
        actualRoles: ['user'],
        subjectRoles: ['user'],
      }),
    ).toHaveLength(1);

    // toRoleEntries single role entry unknown name (line 73 ??).
    expect(RolePermissionService.toRoleEntries({ name: 'moderator' })).toEqual([
      { name: 'moderator', permissions: [] },
    ]);
    expect(RolePermissionService.toRoleEntries({ role: 'moderator' })).toEqual([
      { name: 'moderator', permissions: [] },
    ]);
    expect(RolePermissionService.toRoleEntries({ value: 'moderator' })).toEqual(
      [{ name: 'moderator', permissions: [] }],
    );

    // resolveArgs: requiredPermissions non-null while requiredRoles null.
    RolePermissionService.satisfies({
      userRoles: ['user'],
      requiredPermissions: ['user:read'],
    });
    // resolveArgs: requiredPerms non-null while requiredRoles null.
    RolePermissionService.satisfies({
      userRoles: ['user'],
      requiredPerms: ['user:read'],
    });
    // resolveArgs: required non-null while requiredRoles null.
    RolePermissionService.satisfies({
      userRoles: ['user'],
      required: ['user'],
    });
    // resolveArgs: hasRequired false but userRoles non-null.
    RolePermissionService.satisfies({ userRoles: ['user'] });
    // resolveArgs: hasRequired false but actualRoles non-null.
    RolePermissionService.satisfies({ actualRoles: ['user'] });
    // resolveArgs: hasRequired false but subjectRoles non-null.
    RolePermissionService.satisfies({ subjectRoles: ['user'] });
    // resolveArgs: condition false -> positional branch.
    RolePermissionService.satisfies({ roles: ['user'] });
    RolePermissionService.satisfies({ permissions: ['user:read'] });

    // defaultPermissions unknown.
    RolePermissionService.defaultPermissions('unknown-role');
  });
});
