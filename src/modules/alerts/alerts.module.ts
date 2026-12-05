import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  telegramConfig,
  TELEGRAM_CONFIG,
} from '../../common/config/telegram.config.js';
import type { TelegramConfig } from '../../common/config/telegram.config.js';
import { slackConfig, SLACK_CONFIG } from '../../common/config/slack.config.js';
import type { SlackConfig } from '../../common/config/slack.config.js';
import {
  discordConfig,
  DISCORD_CONFIG,
} from '../../common/config/discord.config.js';
import type { DiscordConfig } from '../../common/config/discord.config.js';
import {
  alertsConfig,
  ALERTS_CONFIG,
} from '../../common/config/alerts.config.js';
import type { AlertsConfig } from '../../common/config/alerts.config.js';
import { HttpClientModule } from '../shared/infrastructure/http/http-client.module.js';
import { HTTP_CLIENT_PORT } from '../shared/ports/tokens.js';
import type { HttpClientPort } from '../shared/ports/http-client.port.js';
import { NotifierTelegramAdapter } from './adapters/notifier-telegram.adapter.js';
import { NotifierSlackAdapter } from './adapters/notifier-slack.adapter.js';
import { NotifierDiscordAdapter } from './adapters/notifier-discord.adapter.js';
import { NotifierEmailAdapter } from './adapters/notifier-email.adapter.js';
import { NotifierMemoryAdapter } from './adapters/notifier-memory.adapter.js';
import { AlertRouter } from './application/alert-router.js';
import { MailQueueProducer } from '../mail/application/mail-queue.producer.js';
import { MailModule } from '../mail/mail.module.js';

export const ALERT_ROUTER = Symbol('ALERT_ROUTER');

/**
 * Composition root for the `alerts` bounded context.
 */
@Module({
  imports: [
    ConfigModule.forFeature(telegramConfig),
    ConfigModule.forFeature(slackConfig),
    ConfigModule.forFeature(discordConfig),
    ConfigModule.forFeature(alertsConfig),
    HttpClientModule,
    MailModule,
  ],
  providers: [
    NotifierMemoryAdapter,
    {
      provide: ALERT_ROUTER,
      useFactory: (
        http: HttpClientPort,
        tg: TelegramConfig,
        slack: SlackConfig,
        discord: DiscordConfig,
        alerts: AlertsConfig,
        memory: NotifierMemoryAdapter,
        mailProducer?: MailQueueProducer,
      ) => {
        const notifiers = {
          telegram: new NotifierTelegramAdapter(http, tg),
          slack: new NotifierSlackAdapter(http, slack),
          discord: new NotifierDiscordAdapter(http, discord),
          ...(mailProducer
            ? {
                email: new NotifierEmailAdapter(mailProducer, {
                  enabled: true,
                  to: alerts.emailTo,
                  locale: alerts.emailLocale,
                }),
              }
            : {}),
        };
        return new AlertRouter({ notifiers, fallback: memory, config: alerts });
      },
      inject: [
        HTTP_CLIENT_PORT,
        TELEGRAM_CONFIG,
        SLACK_CONFIG,
        DISCORD_CONFIG,
        ALERTS_CONFIG,
        NotifierMemoryAdapter,
        { token: MailQueueProducer, optional: true },
      ],
    },
  ],
  exports: [ALERT_ROUTER, NotifierMemoryAdapter],
})
export class AlertsModule {}
