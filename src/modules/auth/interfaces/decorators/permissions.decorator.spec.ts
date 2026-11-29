import { describe, expect, it } from 'vitest';
import {
  PERMISSIONS_KEY,
  RequirePermissions,
} from './permissions.decorator.js';
import { Permission } from '../../domain/value-objects/permission.vo.js';

describe('RequirePermissions decorator', () => {
  it('stores supplied values', () => {
    class Target {}
    const decorator = RequirePermissions('user:read', 'user:write');
    decorator(Target);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, Target)).toEqual([
      'user:read',
      'user:write',
    ]);
  });

  it('rejects invalid permission', () => {
    expect(() => RequirePermissions('')).toThrow();
  });

  it('accepts Permission instances', () => {
    class Target {}
    const p1 = new Permission('user:read');
    const p2 = Permission.from('user:write');
    const decorator = RequirePermissions(p1, p2);
    decorator(Target);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, Target)).toEqual([p1, p2]);
  });
});
