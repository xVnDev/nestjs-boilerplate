/**
 * @file Typed Slack notifier configuration slice.
 */

import { registerAs } from '@nestjs/config';
import { readBoolean, readPositiveInt } from './env-readers.js';

export interface SlackConfig {
  enabled: boolean;
  webhookUrl?: string;
  timeoutMs: number;
}

export const slackConfig = registerAs<SlackConfig>('slack', () => {
  const env = process.env as unknown as Record<string, unknown>;
  const webhookUrl =
    typeof env.SLACK_WEBHOOK_URL === 'string' &&
    env.SLACK_WEBHOOK_URL.trim().length > 0
      ? env.SLACK_WEBHOOK_URL.trim()
      : undefined;

  return {
    enabled: readBoolean(env.SLACK_ENABLED, false),
    webhookUrl,
    timeoutMs: readPositiveInt(env.SLACK_TIMEOUT_MS, 5000),
  };
});

export const SLACK_CONFIG = slackConfig.KEY;
