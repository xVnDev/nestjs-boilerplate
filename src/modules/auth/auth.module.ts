import { Module } from '@nestjs/common';
import { HttpClientModule } from '@nestjs/http-client';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module.js';
import { ApiKeysController } from './controllers/api-keys.controller.js';
import { AuthController } from './controllers/auth.controller.js';
import { MfaController } from './controllers/mfa.controller.js';
import { MagicLinkController } from './controllers/magic-link.controller.js';
import { PasskeyController } from './controllers/passkey.controller.js';
import { MeController } from '../users/controllers/me.controller.js';
import { ApiKeyEntity } from './entities/api-key.entity.js';
import { SecurityEventEntity } from './entities/security-event.entity.js';
import { AuthEmailVerificationHandler } from './handlers/email-verification.handler.js';
import { AuthPasswordResetHandler } from './handlers/password-reset.handler.js';
import { AuthMagicLinkHandler } from './handlers/magic-link.handler.js';
import { PasskeyAccounts } from './handlers/passkey-accounts.handler.js';
import { SecurityEventsRetentionJob } from './jobs/security-events-retention.job.js';
import { AccountNotificationsListener } from './listeners/account-notifications.listener.js';
import { AuthSecurityListener } from './listeners/auth-security.listener.js';
import { ApiKeyAuth } from './providers/api-key-auth.provider.js';
import { JwtAuth } from './providers/jwt-auth.provider.js';
import { SessionAuth } from './providers/session-auth.provider.js';
import { AccountMailService } from './services/account-mail.service.js';
import { ApiKeysRepository } from './services/api-keys.repository.js';
import {
  BreachCheckService,
  breachRangeUrl,
} from './services/breach-check.service.js';
import { CredentialsService } from './services/credentials.service.js';
import { LoginAttemptsService } from './services/login-attempts.service.js';
import { PasswordPolicyService } from './services/password-policy.service.js';
import { SecurityEventsRepository } from './services/security-events.repository.js';
import { SecurityNotificationsService } from './services/security-notifications.service.js';
import { SecurityEventsService } from './services/security-events.service.js';
import { TypeOrmAuthenticationStore } from './services/typeorm-authentication.store.js';

/**
 * The app's side of authentication: the credential providers, the password
 * checks, the account mail flows, API keys, and the routes that sign in, sign
 * out, verify an address and reset a password. The auth stack module imports
 * it next to `AuthenticationModule`, whose global registry and services these
 * providers use.
 */
@Module({
  imports: [
    UsersModule,
    TypeOrmModule.forFeature([ApiKeyEntity, SecurityEventEntity]),
    // The breach lookup talks to one host only: the range API.
    HttpClientModule.register({ baseUrl: breachRangeUrl, name: 'hibp' }),
  ],
  controllers: [
    AuthController,
    MfaController,
    MagicLinkController,
    PasskeyController,
    ApiKeysController,
    MeController,
  ],
  providers: [
    CredentialsService,
    PasswordPolicyService,
    BreachCheckService,
    LoginAttemptsService,
    SecurityEventsRepository,
    SecurityEventsService,
    SecurityEventsRetentionJob,
    SecurityNotificationsService,
    AuthSecurityListener,
    AccountNotificationsListener,
    AccountMailService,
    SessionAuth,
    JwtAuth,
    TypeOrmAuthenticationStore,
    AuthEmailVerificationHandler,
    AuthPasswordResetHandler,
    AuthMagicLinkHandler,
    PasskeyAccounts,
    ApiKeysRepository,
    ApiKeyAuth,
  ],
})
export class AuthModule {}
