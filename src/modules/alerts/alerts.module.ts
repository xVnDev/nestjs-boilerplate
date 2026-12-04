import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { telegramConfig } from '../../common/config/telegram.config.js';
import { slackConfig } from '../../common/config/slack.config.js';
import { discordConfig } from '../../common/config/discord.config.js';

/**
 * Composition root for the `alerts` bounded context.
 */
@Module({
  imports: [
    ConfigModule.forFeature(telegramConfig),
    ConfigModule.forFeature(slackConfig),
    ConfigModule.forFeature(discordConfig),
  ],
})
export class AlertsModule {}


