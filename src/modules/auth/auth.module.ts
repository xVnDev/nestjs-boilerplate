import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './controllers/auth.controller.js';
import { AuthEmailVerificationHandler } from './handlers/email-verification.handler.js';
import { AuthPasswordResetHandler } from './handlers/password-reset.handler.js';
import { JwtAuth } from './providers/jwt-auth.provider.js';
import { SessionAuth } from './providers/session-auth.provider.js';
import { CredentialsService } from './services/credentials.service.js';
import { TypeOrmAuthenticationStore } from './services/typeorm-authentication.store.js';

/**
 * Sign-in for the web app and the mobile/API clients. Its providers register
 * themselves with the authentication registry in their constructors, so the
 * module stays plain data.
 */
@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [
    CredentialsService,
    SessionAuth,
    JwtAuth,
    TypeOrmAuthenticationStore,
    AuthEmailVerificationHandler,
    AuthPasswordResetHandler,
  ],
})
export class AuthModule {}
