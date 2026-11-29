/**
 * @file Role value object.
 */

import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { ValueObject } from '../../../shared/domain/value-object.base.js';
import { Permission } from './permission.vo.js';

export type RoleName = 'admin' | 'user';

const KNOWN_ROLE_NAMES = new Set<string>(['admin', 'user']);

const DEFAULT_PERMISSIONS: Record<string, string[]> = {
  admin: ['user:read', 'user:write', 'user:delete'],
  user: ['user:read'],
};

type RoleProps = { name: string; permissions: string[] };

function normaliseName(raw: unknown): string {
  if (raw instanceof Role) return raw.name;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    raw = obj.name ?? obj.role ?? obj.value;
  }
  const normalised = (raw ?? '').toString().trim().toLowerCase();
  if (normalised.length === 0) {
    throw new ValidationDomainError('Role name must not be empty');
  }
  if (!KNOWN_ROLE_NAMES.has(normalised)) {
    throw new ValidationDomainError(`Unknown role: ${normalised}`);
  }
  return normalised;
}

function normalisePermissions(
  raw: unknown,
  name: string,
  provided: boolean,
): string[] {
  if (!provided) {
    return [...(DEFAULT_PERMISSIONS[name] ?? [])];
  }
  if (raw == null) return [];
  const list = Array.isArray(raw) ? raw : [raw];
  const perms = list.map((item) =>
    item instanceof Permission ? item.value : new Permission(item as any).value,
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of perms) {
    if (seen.has(p)) continue;
    seen.add(p);
    out.push(p);
  }
  return out;
}

export class Role extends ValueObject<RoleProps> {
  public constructor(
    nameOrProps:
      | string
      | Role
      | {
          name?: string;
          role?: string;
          value?: string;
          permissions?: unknown;
          perms?: unknown;
        },
    permissions?: unknown,
    options?: { permissionsProvided?: boolean },
  ) {
    const propsLike =
      nameOrProps &&
      typeof nameOrProps === 'object' &&
      !(nameOrProps instanceof Role)
        ? (nameOrProps as Record<string, unknown>)
        : null;

    const name = normaliseName(propsLike ? propsLike : nameOrProps);

    let rawPerms: unknown;
    let provided: boolean;
    if (propsLike) {
      if (Object.prototype.hasOwnProperty.call(propsLike, 'permissions')) {
        rawPerms = propsLike.permissions;
        provided = true;
      } else if (Object.prototype.hasOwnProperty.call(propsLike, 'perms')) {
        rawPerms = propsLike.perms;
        provided = true;
      } else {
        rawPerms = permissions;
        provided = options?.permissionsProvided ?? permissions !== undefined;
      }
    } else if (nameOrProps instanceof Role) {
      rawPerms = nameOrProps.permissions;
      provided = true;
    } else {
      rawPerms = permissions;
      provided = options?.permissionsProvided ?? permissions !== undefined;
    }

    const perms = normalisePermissions(rawPerms, name, provided);

    super({ name, permissions: perms });
    Object.freeze(this);
  }

  public get name(): string {
    return this.getProps().name;
  }

  public get value(): string {
    return this.name;
  }

  public get permissions(): Permission[] {
    return this.getProps().permissions.map((p) => new Permission(p));
  }

  public has(permission: Permission | string): boolean {
    const target =
      permission instanceof Permission
        ? permission.value
        : (permission ?? '').toString().trim();
    return this.getProps().permissions.some((p) => p === target);
  }

  public override equals(other: unknown): boolean {
    return super.equals(other);
  }

  public static from(
    name: string,
    permissions?: Array<Permission | string>,
  ): Role {
    return new Role(name, permissions, {
      permissionsProvided: permissions !== undefined,
    });
  }

  public static of(
    name: string,
    permissions?: Array<Permission | string>,
  ): Role {
    return Role.from(name, permissions);
  }

  public static admin(permissions?: Array<Permission | string>): Role {
    return permissions === undefined
      ? new Role('admin')
      : Role.from('admin', permissions);
  }

  public static user(permissions?: Array<Permission | string>): Role {
    return permissions === undefined
      ? new Role('user')
      : Role.from('user', permissions);
  }
}

export type RoleValueObject = Role;
