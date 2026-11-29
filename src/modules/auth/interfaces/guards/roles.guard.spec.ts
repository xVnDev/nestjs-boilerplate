import { describe, expect, it, vi } from 'vitest';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY, PERMISSIONS_KEY } from '../decorators/index.js';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  function makeContext(user?: any) {
    const handler = function handler() {};
    const controller = class Controller {};
    const req = { user };
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      switchToHttp: vi.fn(() => ({ getRequest: vi.fn(() => req) })),
    } as unknown as ExecutionContext;
    return { context, handler, controller, req };
  }

  it('allows when no metadata', () => {
    const { context } = makeContext({ roles: ['user'] });
    const reflector = { getAllAndOverride: vi.fn(() => undefined) } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('allows matching role', () => {
    const { context } = makeContext({ roles: ['admin'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('throws 403 for missing role', () => {
    const { context } = makeContext({ roles: ['user'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('throws 403 for unauthenticated principal', () => {
    const { context } = makeContext(undefined);
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('allows by permission', () => {
    const { context } = makeContext({ roles: ['admin'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === PERMISSIONS_KEY ? ['user:write'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('denies by permission for user', () => {
    const { context } = makeContext({ roles: ['user'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === PERMISSIONS_KEY ? ['user:write'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('handles multiple required roles', () => {
    const { context } = makeContext({ roles: ['user'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin', 'user'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('denies expired-claim principal with no roles', () => {
    const { context } = makeContext({ roles: [], expired: true });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('falls back to Reflect metadata', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    Reflect.defineMetadata(ROLES_KEY, ['admin'], handler);
    const req = { user: { roles: ['admin'] } };
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      switchToHttp: vi.fn(() => ({ getRequest: vi.fn(() => req) })),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard();
    expect(guard.canActivate(context)).toBe(true);
  });
});