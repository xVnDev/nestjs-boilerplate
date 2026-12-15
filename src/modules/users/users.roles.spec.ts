import type { Role, User } from './users.types.js';
import { hasRole, isAdmin, isStaff } from './users.roles.js';

const user = (roles: Role[]): User => ({
  id: 'user',
  email: 'ada@example.com',
  emailVerified: true,
  roles,
  locale: 'en',
  emailVerifiedAt: null,
  lastLoginAt: null,
  disabledAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
});

describe('user role helpers', () => {
  it('checks a role on an account', () => {
    expect(hasRole(user(['staff']), 'staff')).toBe(true);
    expect(hasRole(user(['customer']), 'staff')).toBe(false);
  });

  it('recognizes an administrator', () => {
    expect(isAdmin(user(['admin']))).toBe(true);
    expect(isAdmin(user(['staff']))).toBe(false);
  });

  it('recognizes a staff member', () => {
    expect(isStaff(user(['staff']))).toBe(true);
    expect(isStaff(user(['customer']))).toBe(false);
  });

  it('treats a guest as having no roles', () => {
    expect(hasRole(null, 'admin')).toBe(false);
    expect(isAdmin(null)).toBe(false);
    expect(isStaff(null)).toBe(false);
  });
});
