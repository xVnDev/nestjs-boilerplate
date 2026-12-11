import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { SessionAuth } from './providers/session-auth.provider.js';

/**
 * The app's side of authentication: the session provider registered with
 * `AuthenticationModule`. The auth stack module imports it next to
 * `AuthenticationModule`, whose global registry and services the provider
 * uses.
 */
@Module({
  imports: [UsersModule],
  providers: [SessionAuth],
})
export class AuthModule {}
