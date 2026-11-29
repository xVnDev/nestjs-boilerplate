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
});