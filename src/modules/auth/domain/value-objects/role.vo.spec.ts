import { describe, expect, it } from 'vitest';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { Permission } from './permission.vo.js';
import { Role } from './role.vo.js';

describe('Role', () => {
  it('rejects empty and unknown', () => {
    expect(() => new Role('')).toThrow(ValidationDomainError);
    expect(() => new Role('unknown-role')).toThrow(ValidationDomainError);
  });

  it('holds permissions and has/equals', () => {
    const perm = new Permission('user:read');
    const role = new Role('admin', [perm]);
    expect(role.name).toBe('admin');
    expect(role.has(perm)).toBe(true);
    expect(role.has('user:read')).toBe(true);
    expect(role.has('user:write')).toBe(false);
    const same = new Role('admin', [new Permission('user:read')]);
    expect(role.equals(same)).toBe(true);
  });

  it('defaults permissions when none provided', () => {
    const admin = new Role('admin');
    expect(admin.has('user:read')).toBe(true);
    expect(admin.has('user:write')).toBe(true);
    const user = new Role('user');
    expect(user.has('user:read')).toBe(true);
    expect(user.has('user:write')).toBe(false);
  });

  it('constructs from object and factories', () => {
    const role = new Role({ name: 'user', permissions: ['user:read'] });
    expect(role.name).toBe('user');
    expect(Role.admin().name).toBe('admin');
    expect(Role.user().name).toBe('user');
    expect(Role.from('admin', ['user:read']).has('user:read')).toBe(true);
    expect(Role.of('user').has('user:read')).toBe(true);
  });

  it('dedupes permissions', () => {
    const role = new Role('admin', ['user:read', 'user:read']);
    expect(role.permissions).toHaveLength(1);
  });

  it('does not equal different role', () => {
    const a = new Role('admin');
    const b = new Role('user');
    expect(a.equals(b)).toBe(false);
    expect(a.equals('admin' as any)).toBe(false);
  });

  it('constructs from object with external permissions param', () => {
    const role = new Role({ name: 'user' }, ['user:read']);
    expect(role.name).toBe('user');
    expect(role.has('user:read')).toBe(true);
  });

  it('constructs from object with perms property', () => {
    const role = new Role({ name: 'admin', perms: ['user:read'] });
    expect(role.name).toBe('admin');
    expect(role.has('user:read')).toBe(true);
  });

  it('constructs from a Role instance', () => {
    const original = new Role('admin', ['user:read']);
    const copy = new Role(original as any);
    expect(copy.name).toBe('admin');
    expect(copy.value).toBe('admin');
    expect(copy.equals(original)).toBe(true);
  });

  it('exposes value getter', () => {
    const role = new Role('user');
    expect(role.value).toBe('user');
  });

  it('covers factories with permissions', () => {
    expect(Role.from('admin', ['user:read']).has('user:read')).toBe(true);
    expect(Role.of('user', ['user:read']).has('user:read')).toBe(true);
    expect(Role.admin(['user:read']).has('user:read')).toBe(true);
    expect(Role.user(['user:read']).has('user:read')).toBe(true);
  });

  it('covers null permissions branch', () => {
    const role = new Role({ name: 'admin', permissions: null as any });
    expect(role.permissions).toEqual([]);
  });
});
