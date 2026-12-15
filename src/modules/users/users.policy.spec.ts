import type { Role, User } from './users.types.js';
import { UserPolicy } from './users.policy.js';

const user = (roles: Role[], id = 'user'): User => ({
  id,
  email: `${id}@example.com`,
  emailVerified: true,
  roles,
  locale: 'en',
  emailVerifiedAt: null,
  lastLoginAt: null,
  disabledAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
});

describe('UserPolicy', () => {
  const policy = new UserPolicy();

  describe('before', () => {
    it('lets an administrator through', () => {
      expect(policy.before(user(['admin']))).toBe(true);
    });

    it('leaves staff and customers to the ability', () => {
      expect(policy.before(user(['staff']))).toBeUndefined();
      expect(policy.before(user(['customer']))).toBeUndefined();
    });

    it('leaves a guest to the ability', () => {
      expect(policy.before(null)).toBeUndefined();
    });
  });

  describe('viewAll', () => {
    it('lets staff list the accounts', () => {
      expect(policy.viewAll(user(['staff']))).toBe(true);
    });

    it('denies customers and guests', () => {
      expect(policy.viewAll(user(['customer']))).toBe(false);
      expect(policy.viewAll(null)).toBe(false);
    });
  });

  describe('view', () => {
    it('lets a customer read their own account', () => {
      expect(policy.view(user(['customer']), 'user')).toBe(true);
    });

    it('lets staff read any account', () => {
      expect(policy.view(user(['staff']), 'other')).toBe(true);
    });

    it('denies another account to a customer', () => {
      expect(policy.view(user(['customer']), 'other')).toBe(false);
    });

    it('denies a guest', () => {
      expect(policy.view(null, 'user')).toBe(false);
    });
  });

  describe('update and delete', () => {
    it('deny everyone but the administrators before() lets through', () => {
      expect(policy.update(user(['staff']))).toBe(false);
      expect(policy.delete(user(['staff']))).toBe(false);
      expect(policy.update(null)).toBe(false);
      expect(policy.delete(null)).toBe(false);
    });
  });
});
