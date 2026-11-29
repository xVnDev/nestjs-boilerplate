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

  // normalizeRoleValue object branches
  it('normalizes role objects with name/role/value', () => {
    for (const prop of ['name', 'role', 'value']) {
      const { context } = makeContext({ roles: [{ [prop]: 'admin' }] });
      const reflector = {
        getAllAndOverride: vi.fn((key: string) =>
          key === ROLES_KEY ? ['admin'] : undefined,
        ),
      } as any;
      const guard = new RolesGuard(reflector);
      expect(guard.canActivate(context)).toBe(true);
    }
  });

  it('normalizes non-object role values', () => {
    const { context } = makeContext({ roles: [42] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('normalizes null role entries', () => {
    const { context } = makeContext({ roles: [null] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  // extractUserRoles branches
  it('extracts role array', () => {
    const { context } = makeContext({ role: ['admin'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('extracts role string', () => {
    const { context } = makeContext({ role: 'admin' });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('extracts roles string', () => {
    const { context } = makeContext({ roles: 'admin' });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('extracts fallback empty roles', () => {
    const { context } = makeContext({ expired: true });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  // single (non-array) required role/permission
  it('handles single required role value', () => {
    const { context } = makeContext({ roles: ['admin'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? 'admin' : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('handles single required permission value', () => {
    const { context } = makeContext({ roles: ['admin'] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === PERMISSIONS_KEY ? 'user:write' : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  // controller-level metadata fallback without reflector
  it('falls back to controller metadata', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    Reflect.defineMetadata(ROLES_KEY, ['admin'], controller);
    const req = { user: { roles: ['admin'] } };
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      switchToHttp: vi.fn(() => ({ getRequest: vi.fn(() => req) })),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard();
    expect(guard.canActivate(context)).toBe(true);
  });

  // permission object mapping
  it('maps permission objects with value/name/fallback', () => {
    for (const p of [{ value: 'user:write' }, { name: 'user:write' }, {}]) {
      const { context } = makeContext({ roles: ['admin'] });
      const reflector = {
        getAllAndOverride: vi.fn((key: string) =>
          key === PERMISSIONS_KEY ? [p] : undefined,
        ),
      } as any;
      const guard = new RolesGuard(reflector);
      if (p && ((p as any).value || (p as any).name)) {
        expect(guard.canActivate(context)).toBe(true);
      } else {
        expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
      }
    }
  });

  // getRequest branches
  it('getRequest switchToHttp throws', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      switchToHttp: vi.fn(() => {
        throw new Error('boom');
      }),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('getRequest via getRequest method', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    const req = { user: { roles: ['admin'] } };
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      getRequest: vi.fn(() => req),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('getRequest via getArgs', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    const req = { user: { roles: ['admin'] } };
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      getArgs: vi.fn(() => [req]),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard(reflector);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('getRequest fallback undefined', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('getRequest switchToHttp returns undefined', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      switchToHttp: vi.fn(() => undefined),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('normalizes role objects without string props', () => {
    const { context } = makeContext({ roles: [{ foo: 'bar' }] });
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });

  it('getRequest ctx without req', () => {
    const handler = function handler() {};
    const controller = class Controller {};
    const reflector = {
      getAllAndOverride: vi.fn((key: string) =>
        key === ROLES_KEY ? ['admin'] : undefined,
      ),
    } as any;
    const context = {
      getHandler: vi.fn(() => handler),
      getClass: vi.fn(() => controller),
      switchToHttp: vi.fn(() => ({ getRequest: vi.fn(() => undefined) })),
    } as unknown as ExecutionContext;
    const guard = new RolesGuard(reflector);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});