/**
 * @file Typed Telegram notifier configuration slice.
 */

import { registerAs } from '@nestjs/config';
import { readBoolean, readPositiveInt } from './env-readers.js';

export interface TelegramConfig {
  enabled: boolean;
  botToken?: string;
  chatId?: string;
  apiBaseUrl: string;
  timeoutMs: number;
}

function trimTrailingSlashes(value: string): string {
  let end = value.length;
  while (end > 0 && value[end - 1] === '/') {
    end -= 1;
  }
  return end === value.length ? value : value.slice(0, end);
}

export const telegramConfig = registerAs<TelegramConfig>('telegram', () => {
  const env = process.env as unknown as Record<string, unknown>;
  const botToken =
    typeof env.TELEGRAM_BOT_TOKEN === 'string' &&
    env.TELEGRAM_BOT_TOKEN.trim().length > 0
      ? env.TELEGRAM_BOT_TOKEN.trim()
      : undefined;
  const chatId =
    typeof env.TELEGRAM_CHAT_ID === 'string' &&
    env.TELEGRAM_CHAT_ID.trim().length > 0
      ? env.TELEGRAM_CHAT_ID.trim()
      : undefined;
  const apiBaseUrl =
    typeof env.TELEGRAM_API_BASE_URL === 'string' &&
    env.TELEGRAM_API_BASE_URL.trim().length > 0
      ? trimTrailingSlashes(env.TELEGRAM_API_BASE_URL.trim())
      : 'https://api.telegram.org';

  return {
    enabled: readBoolean(env.TELEGRAM_ENABLED, false),
    botToken,
    chatId,
    apiBaseUrl,
    timeoutMs: readPositiveInt(env.TELEGRAM_TIMEOUT_MS, 5000),
  };
});

export const TELEGRAM_CONFIG = telegramConfig.KEY;
