import { describe, expect, it } from 'vitest';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { Permission } from './permission.vo.js';

describe('Permission', () => {
  it('rejects empty', () => {
    expect(() => new Permission('')).toThrow(ValidationDomainError);
    expect(() => new Permission('   ')).toThrow(ValidationDomainError);
  });

  it('holds value and equals', () => {
    const a = new Permission('user:read');
    const b = new Permission('user:read');
    const c = new Permission('user:write');
    expect(a.value).toBe('user:read');
    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
    expect(a.toString()).toBe('user:read');
  });

  it('constructs from object and factories', () => {
    const p = new Permission({ value: 'user:delete' });
    expect(p.value).toBe('user:delete');
    expect(Permission.from('user:read').value).toBe('user:read');
    expect(Permission.of('user:write').value).toBe('user:write');
  });

  it('does not equal non-permission', () => {
    const p = new Permission('user:read');
    expect(p.equals('user:read' as any)).toBe(false);
    expect(p.equals(null)).toBe(false);
  });
});