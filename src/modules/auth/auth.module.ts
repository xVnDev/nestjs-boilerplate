/**
 * @file Composition root for the `auth` bounded context.
 */

import { existsSync } from 'node:fs';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { UserModule } from '../user/user.module.js';
import { authConfig, AUTH_CONFIG } from '../../common/config/auth.config.js';
import type { AuthConfig as AuthConfigType } from '../../common/config/auth.config.js';
import { LocalStrategy } from './strategies/local.strategy.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import { LoginUseCase } from './use-cases/login.use-case.js';
import { RotateRefreshTokenUseCase } from './use-cases/rotate-refresh-token.use-case.js';
import { RevokeTokensUseCase } from './use-cases/revoke-tokens.use-case.js';
import { AuthController } from './interfaces/auth.controller.js';
import { RolesGuard } from './interfaces/guards/roles.guard.js';
import { KeyRegistryAdapter } from './adapters/key-registry.adapter.js';
import { JwtTokenIssuerAdapter } from './adapters/jwt-token-issuer.adapter.js';
import { MemoryTokenIssuerAdapter } from './adapters/memory-token-issuer.adapter.js';
import { MemoryRefreshTokenFamilyRepository } from './adapters/memory-refresh-token-family.repository.js';
import { MemoryTokenBlacklistAdapter } from './adapters/memory-token-blacklist.adapter.js';
import {
  TOKEN_ISSUER,
  REFRESH_TOKEN_FAMILY_REPOSITORY,
  TOKEN_BLACKLIST,
} from '../shared/ports/tokens.js';

@Module({
  imports: [ConfigModule.forFeature(authConfig), UserModule],
  controllers: [AuthController],
  providers: [
    LocalStrategy,
    JwtStrategy,
    RolesGuard,
    LoginUseCase,
    RotateRefreshTokenUseCase,
    {
      provide: KeyRegistryAdapter,
      useFactory: (cfg: AuthConfigType) => new KeyRegistryAdapter(cfg),
      inject: [AUTH_CONFIG],
    },
    {
      provide: TOKEN_ISSUER,
      useFactory: (cfg: AuthConfigType, registry: KeyRegistryAdapter) => {
        if (
          cfg.privateKeyPath &&
          cfg.publicKeyPath &&
          existsSync(cfg.privateKeyPath) &&
          existsSync(cfg.publicKeyPath)
        ) {
          return new JwtTokenIssuerAdapter(registry, cfg);
        }
        return new MemoryTokenIssuerAdapter(cfg);
      },
      inject: [AUTH_CONFIG, KeyRegistryAdapter],
    },
    {
      provide: REFRESH_TOKEN_FAMILY_REPOSITORY,
      useFactory: () => new MemoryRefreshTokenFamilyRepository(),
    },
    {
      provide: TOKEN_BLACKLIST,
      useFactory: () => new MemoryTokenBlacklistAdapter(60_000),
    },
    RevokeTokensUseCase,
  ],
  exports: [
    LocalStrategy,
    JwtStrategy,
    RolesGuard,
    LoginUseCase,
    RotateRefreshTokenUseCase,
    KeyRegistryAdapter,
    TOKEN_ISSUER,
    REFRESH_TOKEN_FAMILY_REPOSITORY,
    TOKEN_BLACKLIST,
    RevokeTokensUseCase,
  ],
})
export class AuthModule {}
