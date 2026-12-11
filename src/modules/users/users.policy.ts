import { Policy, type PolicyBefore } from '@nestjs/authorization';
import type { User } from './users.types.js';
import { isAdmin, isStaff } from './users.roles.js';

/**
 * Who may see and change accounts.
 *
 * `before()` lets an administrator through every check, including ones added
 * later. The abilities below then only describe what everyone else may do:
 * staff read the listing and any account, and a customer reads their own.
 * Changing roles, and deleting an account, are the administrator's, so those
 * abilities deny everyone and leave the decision to `before()`.
 */
@Policy()
export class UserPolicy implements PolicyBefore<User> {
  before(user: User | null): boolean | undefined {
    if (isAdmin(user)) {
      return true;
    }
  }

  viewAll(user: User | null): boolean {
    return isStaff(user);
  }

  view(user: User | null, id: string): boolean {
    return user !== null && (user.id === id || isStaff(user));
  }

  /** `before()` lets administrators through; nobody else changes roles. */
  update(_user: User | null): boolean {
    return false;
  }

  /** `before()` lets administrators through; nobody else deletes accounts. */
  delete(_user: User | null): boolean {
    return false;
  }
}
