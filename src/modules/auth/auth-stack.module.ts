import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { Module } from '@nestjs/common';
import { authConfig } from '../../config/index.js';
import { UsersModule } from '../users/users.module.js';
import { AuthModule } from './auth.module.js';

/**
 * The whole auth stack, registered only when a database is on.
 *
 * `AuthenticationModule` comes before `AuthorizationModule`, so the guard that
 * resolves the caller runs before the guard that decides what they may do.
 * `UsersModule` registers the accounts and `UserPolicy`; `AuthModule` the
 * credential providers, the account mail flows and the auth routes.
 */
@Module({
  imports: [
    AuthenticationModule.forRootAsync(authConfig.asProvider()),
    AuthorizationModule.forRoot(),
    UsersModule,
    AuthModule,
  ],
})
export class AuthStackModule {}
