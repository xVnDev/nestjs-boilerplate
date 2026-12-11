import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './controllers/auth.controller.js';
import { JwtAuth } from './providers/jwt-auth.provider.js';
import { SessionAuth } from './providers/session-auth.provider.js';
import { CredentialsService } from './services/credentials.service.js';

/**
 * The app's side of authentication: the two credential providers, the
 * password checks, and the routes that sign in and issue tokens. The auth
 * stack module imports it next to `AuthenticationModule`, whose global
 * registry and services these providers use.
 */
@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [CredentialsService, SessionAuth, JwtAuth],
})
export class AuthModule {}
