/**
 * @file Typed Discord notifier configuration slice.
 */

import { registerAs } from '@nestjs/config';
import { readBoolean, readPositiveInt } from './env-readers.js';

export interface DiscordConfig {
  enabled: boolean;
  webhookUrl?: string;
  timeoutMs: number;
}

export const discordConfig = registerAs<DiscordConfig>('discord', () => {
  const env = process.env as unknown as Record<string, unknown>;
  const webhookUrl =
    typeof env.DISCORD_WEBHOOK_URL === 'string' &&
    env.DISCORD_WEBHOOK_URL.trim().length > 0
      ? env.DISCORD_WEBHOOK_URL.trim()
      : undefined;

  return {
    enabled: readBoolean(env.DISCORD_ENABLED, false),
    webhookUrl,
    timeoutMs: readPositiveInt(env.DISCORD_TIMEOUT_MS, 5000),
  };
});

export const DISCORD_CONFIG = discordConfig.KEY;
