import type { User } from '../users/users.types.js';

/**
 * Tells `@nestjs/authentication` what a signed-in user is. `@CurrentUser()`
 * and the two providers below then agree on one type, which the compiler
 * checks.
 */
declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
  }
}
