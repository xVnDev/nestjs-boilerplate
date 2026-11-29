/**
 * @file Pure RBAC decision service.
 */

import { Role } from '../value-objects/role.vo.js';
import { Permission } from '../value-objects/permission.vo.js';

const DEFAULT_PERMISSIONS: Record<string, string[]> = {
  admin: ['user:read', 'user:write', 'user:delete'],
  user: ['user:read'],
};

const IMPLIED_ROLES: Record<string, string[]> = {
  admin: ['user'],
};

interface RoleEntry {
  name: string;
  permissions: string[];
}

function toStringArray(value: unknown): string[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value.flatMap((v) => toStringArray(v));
  if (value instanceof Set) return [...value].flatMap((v) => toStringArray(v));
  if (value instanceof Role) return [value.name];
  if (value instanceof Permission) return [value.value];
  if (typeof value === 'string') return [value];
  if (typeof value === 'number' || typeof value === 'boolean')
    return [String(value)];
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (Array.isArray(obj.roles)) return toStringArray(obj.roles);
    if (Array.isArray(obj.requiredRoles))
      return toStringArray(obj.requiredRoles);
    if (Array.isArray(obj.requiredPermissions))
      return toStringArray(obj.requiredPermissions);
    if (Array.isArray(obj.permissions)) return toStringArray(obj.permissions);
    if (Array.isArray(obj.perms)) return toStringArray(obj.perms);
    if (typeof obj.role === 'string') return [obj.role];
    if (typeof obj.name === 'string') return [obj.name];
    if (typeof obj.value === 'string') return [obj.value];
    return [];
  }
  return [];
}

function toRoleEntries(value: unknown): RoleEntry[] {
  if (value == null) return [];
  if (Array.isArray(value)) return value.flatMap((v) => toRoleEntries(v));
  if (value instanceof Set) return [...value].flatMap((v) => toRoleEntries(v));
  if (value instanceof Role) {
    return [
      {
        name: value.name.toLowerCase(),
        permissions: value.permissions.map((p) => p.value),
      },
    ];
  }
  if (typeof value === 'string') {
    const name = value.trim().toLowerCase();
    return [{ name, permissions: (DEFAULT_PERMISSIONS[name] ?? []).slice() }];
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // Unwrap containers.
    if (
      obj.userRoles != null ||
      obj.actualRoles != null ||
      obj.subjectRoles != null
    ) {
      return toRoleEntries(
        obj.userRoles ?? obj.actualRoles ?? obj.subjectRoles,
      );
    }
    if (
      obj.roles != null &&
      obj.requiredRoles == null &&
      obj.requiredPermissions == null &&
      obj.permissions == null
    ) {
      // Ambiguous: treat `roles` as the user role set only when no required* fields.
      return toRoleEntries(obj.roles);
    }
    // Single role entry.
    if (
      typeof obj.name === 'string' ||
      typeof obj.role === 'string' ||
      typeof obj.value === 'string'
    ) {
      const name = String(obj.name ?? obj.role ?? obj.value)
        .trim()
        .toLowerCase();
      const perms = Array.isArray(obj.permissions)
        ? obj.permissions.map((p) => String(p).trim())
        : Array.isArray(obj.perms)
          ? obj.perms.map((p) => String(p).trim())
          : (DEFAULT_PERMISSIONS[name] ?? []).slice();
      return [{ name, permissions: perms }];
    }
    // Container with explicit required fields handled by caller; not a role.
    return [];
  }
  return [];
}

interface ResolvedArgs {
  userRoles: unknown;
  requiredRoles: unknown;
  requiredPermissions: unknown;
}

function resolveArgs(args: unknown[]): ResolvedArgs {
  if (
    args.length === 1 &&
    args[0] &&
    typeof args[0] === 'object' &&
    !Array.isArray(args[0]) &&
    !(args[0] instanceof Role) &&
    !(args[0] instanceof Permission)
  ) {
    const obj = args[0] as Record<string, unknown>;
    const hasRequired =
      obj.requiredRoles != null ||
      obj.requiredPermissions != null ||
      obj.requiredPerms != null ||
      obj.required != null;
    if (
      hasRequired ||
      obj.userRoles != null ||
      obj.actualRoles != null ||
      obj.subjectRoles != null
    ) {
      const requiredRoles =
        obj.requiredRoles ??
        obj.requiredRole ??
        obj.needsRoles ??
        obj.needsRole ??
        [];
      const requiredPermissions =
        obj.requiredPermissions ??
        obj.requiredPerms ??
        obj.permissions ??
        obj.requiredPermsList ??
        [];
      // If permissions provided alongside requiredRoles, treat as required perms.
      const rr = requiredRoles;
      const rp = requiredPermissions;
      return {
        userRoles:
          obj.userRoles ??
          obj.actualRoles ??
          obj.subjectRoles ??
          obj.roles ??
          obj.userRolesList ??
          [],
        requiredRoles: rr,
        requiredPermissions: rp,
      };
    }
  }
  return {
    userRoles: args[0],
    requiredRoles: args[1] ?? [],
    requiredPermissions: args[2] ?? [],
  };
}

export class RolePermissionService {
  public static defaultPermissions(name: string): string[] {
    return (DEFAULT_PERMISSIONS[name.trim().toLowerCase()] ?? []).slice();
  }

  public static toRoleEntries(value: unknown): RoleEntry[] {
    return toRoleEntries(value);
  }

  public static userRoleNames(value: unknown): string[] {
    const names = toRoleEntries(value).map((e) => e.name);
    const expanded = new Set<string>(names);
    for (const name of names) {
      for (const implied of IMPLIED_ROLES[name] ?? []) expanded.add(implied);
    }
    return [...expanded];
  }

  public static userPermissions(value: unknown): string[] {
    const set = new Set<string>();
    for (const e of toRoleEntries(value))
      for (const p of e.permissions) set.add(p);
    return [...set];
  }

  public static hasAnyRole(
    userRoles: unknown,
    requiredRoles: unknown,
  ): boolean {
    const user = RolePermissionService.userRoleNames(userRoles);
    const required = toStringArray(requiredRoles).map((r) =>
      r.trim().toLowerCase(),
    );
    if (required.length === 0) return true;
    return required.some((r) => user.includes(r));
  }

  public static hasAllRoles(
    userRoles: unknown,
    requiredRoles: unknown,
  ): boolean {
    const user = RolePermissionService.userRoleNames(userRoles);
    const required = toStringArray(requiredRoles).map((r) =>
      r.trim().toLowerCase(),
    );
    if (required.length === 0) return true;
    return required.every((r) => user.includes(r));
  }

  public static hasRequiredRoles(
    userRoles: unknown,
    requiredRoles: unknown,
  ): boolean {
    return RolePermissionService.hasAnyRole(userRoles, requiredRoles);
  }

  public static hasPermission(
    userRoles: unknown,
    permission: unknown,
  ): boolean {
    const perms = new Set(RolePermissionService.userPermissions(userRoles));
    const target = (permission ?? '').toString().trim();
    return perms.has(target);
  }

  public static hasAllPermissions(
    userRoles: unknown,
    requiredPermissions: unknown,
  ): boolean {
    const perms = new Set(RolePermissionService.userPermissions(userRoles));
    const required = toStringArray(requiredPermissions).map((p) => p.trim());
    if (required.length === 0) return true;
    return required.every((p) => perms.has(p));
  }

  public static hasRequiredPermissions(
    userRoles: unknown,
    requiredPermissions: unknown,
  ): boolean {
    return RolePermissionService.hasAllPermissions(
      userRoles,
      requiredPermissions,
    );
  }

  public static satisfies(...args: unknown[]): boolean {
    const { userRoles, requiredRoles, requiredPermissions } = resolveArgs(args);
    const rolesOk = RolePermissionService.hasAnyRole(userRoles, requiredRoles);
    const permsOk = RolePermissionService.hasAllPermissions(
      userRoles,
      requiredPermissions,
    );
    return rolesOk && permsOk;
  }

  // Aliases
  public static isSatisfied = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static canAccess = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static hasAccess = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static authorize = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static evaluate = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static check = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static allowed = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static isAllowed = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static decide = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);
  public static validate = (...args: unknown[]) =>
    RolePermissionService.satisfies(...args);

  // Instance delegates
  public hasAnyRole(userRoles: unknown, requiredRoles: unknown): boolean {
    return RolePermissionService.hasAnyRole(userRoles, requiredRoles);
  }
  public hasAllRoles(userRoles: unknown, requiredRoles: unknown): boolean {
    return RolePermissionService.hasAllRoles(userRoles, requiredRoles);
  }
  public hasRequiredRoles(userRoles: unknown, requiredRoles: unknown): boolean {
    return RolePermissionService.hasRequiredRoles(userRoles, requiredRoles);
  }
  public hasPermission(userRoles: unknown, permission: unknown): boolean {
    return RolePermissionService.hasPermission(userRoles, permission);
  }
  public hasAllPermissions(
    userRoles: unknown,
    requiredPermissions: unknown,
  ): boolean {
    return RolePermissionService.hasAllPermissions(
      userRoles,
      requiredPermissions,
    );
  }
  public hasRequiredPermissions(
    userRoles: unknown,
    requiredPermissions: unknown,
  ): boolean {
    return RolePermissionService.hasRequiredPermissions(
      userRoles,
      requiredPermissions,
    );
  }
  public satisfies(...args: unknown[]): boolean {
    return RolePermissionService.satisfies(...args);
  }
  public isSatisfied(...args: unknown[]): boolean {
    return RolePermissionService.isSatisfied(...args);
  }
  public canAccess(...args: unknown[]): boolean {
    return RolePermissionService.canAccess(...args);
  }
  public hasAccess(...args: unknown[]): boolean {
    return RolePermissionService.hasAccess(...args);
  }
  public authorize(...args: unknown[]): boolean {
    return RolePermissionService.authorize(...args);
  }
  public evaluate(...args: unknown[]): boolean {
    return RolePermissionService.evaluate(...args);
  }
  public check(...args: unknown[]): boolean {
    return RolePermissionService.check(...args);
  }
  public allowed(...args: unknown[]): boolean {
    return RolePermissionService.allowed(...args);
  }
  public isAllowed(...args: unknown[]): boolean {
    return RolePermissionService.isAllowed(...args);
  }
  public decide(...args: unknown[]): boolean {
    return RolePermissionService.decide(...args);
  }
  public validate(...args: unknown[]): boolean {
    return RolePermissionService.validate(...args);
  }
}

// Aliases for the service class name.
export { RolePermissionService as RolePermissionDecisionService };
export { RolePermissionService as RbacService };
