import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { telegramConfig } from '../../common/config/telegram.config.js';

/**
 * Composition root for the `alerts` bounded context.
 */
@Module({
  imports: [ConfigModule.forFeature(telegramConfig)],
})
export class AlertsModule {}

