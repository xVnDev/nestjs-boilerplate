import { describe, expect, it } from 'vitest';
import { ROLES_KEY, Roles } from './roles.decorator.js';

describe('Roles decorator', () => {
  it('exports a single metadata key', () => {
    expect(ROLES_KEY).toBe('roles');
  });

  it('stores supplied values', () => {
    class Target {}
    const decorator = Roles('admin', 'user');
    decorator(Target);
    expect(Reflect.getMetadata(ROLES_KEY, Target)).toEqual(['admin', 'user']);
  });

  it('rejects invalid role literals', () => {
    expect(() => Roles('nope')).toThrow();
  });

  it('is a function', () => {
    expect(typeof Roles).toBe('function');
    expect(typeof Roles('admin')).toBe('function');
  });
});