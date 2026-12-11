import type { Role, User } from './users.types.js';

/** Whether the account holds the given role. */
export const hasRole = (user: User | null, role: Role): boolean =>
  user?.roles.includes(role) ?? false;

/** Whether the account is an administrator. */
export const isAdmin = (user: User | null): boolean => hasRole(user, 'admin');

/** Whether the account is staff. */
export const isStaff = (user: User | null): boolean => hasRole(user, 'staff');
