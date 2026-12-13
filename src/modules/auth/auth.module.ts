import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './controllers/auth.controller.js';
import { MfaController } from './controllers/mfa.controller.js';
import { MagicLinkController } from './controllers/magic-link.controller.js';
import { PasskeyController } from './controllers/passkey.controller.js';
import { AuthEmailVerificationHandler } from './handlers/email-verification.handler.js';
import { AuthPasswordResetHandler } from './handlers/password-reset.handler.js';
import { AuthMagicLinkHandler } from './handlers/magic-link.handler.js';
import { PasskeyAccounts } from './handlers/passkey-accounts.handler.js';
import { JwtAuth } from './providers/jwt-auth.provider.js';
import { SessionAuth } from './providers/session-auth.provider.js';
import { AccountMailService } from './services/account-mail.service.js';
import { CredentialsService } from './services/credentials.service.js';
import { TypeOrmAuthenticationStore } from './services/typeorm-authentication.store.js';

/**
 * The app's side of authentication: the two credential providers, the
 * password checks, the account mail flows, and the routes that sign in, sign
 * out, verify an address and reset a password. The auth stack module imports
 * it next to `AuthenticationModule`, whose global registry and services these
 * providers use.
 */
@Module({
  imports: [UsersModule],
  controllers: [
    AuthController,
    MfaController,
    MagicLinkController,
    PasskeyController,
  ],
  providers: [
    CredentialsService,
    AccountMailService,
    SessionAuth,
    JwtAuth,
    TypeOrmAuthenticationStore,
    AuthEmailVerificationHandler,
    AuthPasswordResetHandler,
    AuthMagicLinkHandler,
    PasskeyAccounts,
  ],
})
export class AuthModule {}
