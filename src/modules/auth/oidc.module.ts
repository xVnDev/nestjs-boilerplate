import { Module } from '@nestjs/common';
import { OidcController } from './controllers/oidc.controller.js';
import { AccountLinker } from './handlers/account-linker.handler.js';

/**
 * Sign-in with an OIDC provider: its two routes and the resolver that maps a
 * provider account to a local one. Imported only when Google's client is
 * configured, since the package refuses a resolver without its `oidc` options.
 */
@Module({
  controllers: [OidcController],
  providers: [AccountLinker],
})
export class OidcModule {}
