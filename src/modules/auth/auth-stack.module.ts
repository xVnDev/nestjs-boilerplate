import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { Module } from '@nestjs/common';
import { ConditionalModule } from '@nestjs/config';
import { authConfig, isOidcEnabled } from '../../config/index.js';
import { UsersModule } from '../users/users.module.js';
import { AuthModule } from './auth.module.js';
import { OidcModule } from './oidc.module.js';

/**
 * The whole auth stack, registered only when a database is on.
 *
 * `AuthenticationModule` comes before `AuthorizationModule`, so the guard that
 * resolves the caller runs before the guard that decides what they may do.
 * `UsersModule` registers the accounts and `UserPolicy`; `AuthModule` the
 * credential providers, the account mail flows and the auth routes, and
 * `OidcModule` the provider sign-in when its client is configured.
 */
@Module({
  imports: [
    AuthenticationModule.forRootAsync(authConfig.asProvider()),
    AuthorizationModule.forRoot(),
    UsersModule,
    AuthModule,
    ConditionalModule.registerWhen(OidcModule, isOidcEnabled),
  ],
})
export class AuthStackModule {}
