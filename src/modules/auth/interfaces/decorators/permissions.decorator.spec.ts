import { describe, expect, it } from 'vitest';
import { PERMISSIONS_KEY, RequirePermissions } from './permissions.decorator.js';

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
});