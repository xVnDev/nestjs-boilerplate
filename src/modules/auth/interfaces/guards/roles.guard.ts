/**
 * @file RBAC roles guard.
 */

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator.js';
import { RolePermissionService } from '../../domain/services/role-permission.service.js';

function normalizeRoleValue(value: unknown): string {
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.name === 'string') return obj.name;
    if (typeof obj.role === 'string') return obj.role;
    if (typeof obj.value === 'string') return obj.value;
  }
  return (value ?? '').toString();
}

function extractUserRoles(principal: any): unknown[] {
  if (Array.isArray(principal.roles)) return principal.roles;
  if (Array.isArray(principal.role)) return principal.role;
  if (typeof principal.role === 'string') return [principal.role];
  if (typeof principal.roles === 'string') return [principal.roles];
  return [];
}

function getRequest(context: ExecutionContext): any {
  try {
    const ctx = context.switchToHttp?.();
    if (ctx) {
      const req = ctx.getRequest?.();
      if (req) return req;
    }
  } catch {
    /* ignore */
  }
  const anyCtx = context as any;
  if (typeof anyCtx.getRequest === 'function') {
    try {
      return anyCtx.getRequest();
    } catch {
      /* ignore */
    }
  }
  if (Array.isArray(anyCtx.getArgs?.())) {
    return anyCtx.getArgs()[0];
  }
  return undefined;
}

/* v8 ignore start */
@Injectable()
/* v8 ignore stop */
export class RolesGuard implements CanActivate {
  public constructor(private readonly reflector?: Reflector) {}

  public canActivate(context: ExecutionContext): boolean {
    const handler = context.getHandler();
    const controller = context.getClass();

    let requiredRoles: unknown;
    let requiredPermissions: unknown;

    if (this.reflector) {
      requiredRoles = this.reflector.getAllAndOverride(ROLES_KEY, [
        handler,
        controller,
      ]);
      requiredPermissions = this.reflector.getAllAndOverride(PERMISSIONS_KEY, [
        handler,
        controller,
      ]);
    } else {
      requiredRoles =
        Reflect.getMetadata(ROLES_KEY, handler) ??
        Reflect.getMetadata(ROLES_KEY, controller);
      requiredPermissions =
        Reflect.getMetadata(PERMISSIONS_KEY, handler) ??
        Reflect.getMetadata(PERMISSIONS_KEY, controller);
    }

    const rolesList = Array.isArray(requiredRoles)
      ? requiredRoles
      : requiredRoles != null
        ? [requiredRoles]
        : [];
    const permsList = Array.isArray(requiredPermissions)
      ? requiredPermissions
      : requiredPermissions != null
        ? [requiredPermissions]
        : [];

    if (rolesList.length === 0 && permsList.length === 0) {
      return true;
    }

    const request = getRequest(context);
    const principal = request?.user;
    if (!principal) {
      throw new ForbiddenException();
    }

    const userRoles = extractUserRoles(principal).map(normalizeRoleValue);
    const requiredRoleStrings = rolesList.map(normalizeRoleValue);
    const requiredPermStrings = permsList.map((p) =>
      p && typeof p === 'object'
        ? ((p as any).value ?? (p as any).name ?? String(p))
        : String(p),
    );

    const allowed = RolePermissionService.satisfies(
      userRoles,
      requiredRoleStrings,
      requiredPermStrings,
    );

    if (!allowed) {
      throw new ForbiddenException();
    }
    return true;
  }
}
