import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './controllers/auth.controller.js';
import { SessionAuth } from './providers/session-auth.provider.js';
import { CredentialsService } from './services/credentials.service.js';

/**
 * The app's side of authentication: the session provider, the password
 * checks, and the routes that sign up and sign in. The auth stack module
 * imports it next to `AuthenticationModule`, whose global registry and
 * services these providers use.
 */
@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [CredentialsService, SessionAuth],
})
export class AuthModule {}
