import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { telegramConfig } from '../../common/config/telegram.config.js';
import { slackConfig } from '../../common/config/slack.config.js';

/**
 * Composition root for the `alerts` bounded context.
 */
@Module({
  imports: [ConfigModule.forFeature(telegramConfig), ConfigModule.forFeature(slackConfig)],
})
export class AlertsModule {}


