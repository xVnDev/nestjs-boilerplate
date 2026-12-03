/**
 * @file Shared crypto module wiring AES-256-GCM encryption service.
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ENCRYPTION_SERVICE } from '../ports/tokens.js';
import {
  encryptionConfig,
  ENCRYPTION_CONFIG,
  type EncryptionConfig,
} from '../../../common/config/encryption.config.js';
import { AesGcmEncryptionService } from '../../../common/crypto/aes-gcm-encryption.service.js';

@Module({
  imports: [ConfigModule.forFeature(encryptionConfig)],
  providers: [
    {
      provide: ENCRYPTION_SERVICE,
      useFactory: (cfg: EncryptionConfig) => new AesGcmEncryptionService(cfg),
      inject: [ENCRYPTION_CONFIG],
    },
  ],
  exports: [ENCRYPTION_SERVICE],
})
export class CryptoModule {}
