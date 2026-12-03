/**
 * @file Shared crypto module wiring AES-256-GCM encryption service.
 */

import { Module, OnModuleInit } from '@nestjs/common';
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

@Module({
  imports: [ConfigModule.forFeature(encryptionConfig)],
  providers: [
    {
      provide: ENCRYPTION_SERVICE,
      useFactory: (cfg: EncryptionConfig) => {
        const svc = new AesGcmEncryptionService(cfg);
        registerEncryptedColumnService(svc);
        registerBlindIndexKey(cfg.blindIndexKey);
        return svc;
      },
      inject: [ENCRYPTION_CONFIG],
    },
  ],
  exports: [ENCRYPTION_SERVICE],
})
export class CryptoModule implements OnModuleInit {
  public onModuleInit(): void {
    // registration handled in factory for early TypeORM transformer availability
  }
}
