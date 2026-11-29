/**
 * @file Typed result contract for the RegisterUser use case.
 */

import type { User } from '../../user/domain/entities/user.entity.js';

/**
 * Discriminated result of a registration attempt.
 */
export type RegisterUserResult =
  | {
      kind: 'created';
      status: 'created';
      type: 'created';
      user: User;
    }
  | {
      kind: 'duplicateEmail';
      status: 'duplicateEmail';
      type: 'duplicateEmail';
    };

export type RegisterUserStatus = 'created' | 'duplicateEmail';
