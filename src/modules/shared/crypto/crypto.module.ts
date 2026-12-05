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
import { registerEncryptedColumnService } from '../../../common/crypto/encrypted-column.transformer.js';
import { registerBlindIndexKey } from '../../../common/crypto/blind-index.js';
import { MetricsService } from '../../../common/metrics/metrics.service.js';

@Module({
  imports: [ConfigModule.forFeature(encryptionConfig)],
  providers: [
    {
      provide: ENCRYPTION_SERVICE,
      useFactory: (cfg: EncryptionConfig, metrics?: MetricsService) => {
        const svc = new AesGcmEncryptionService(cfg, metrics);
        registerEncryptedColumnService(svc);
        registerBlindIndexKey(cfg.blindIndexKey);
        return svc;
      },
      inject: [ENCRYPTION_CONFIG, { token: MetricsService, optional: true }],
    },
  ],
  exports: [ENCRYPTION_SERVICE],
})
export class CryptoModule {}
