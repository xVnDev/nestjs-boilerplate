/**
 * @file Typed Telegram notifier configuration slice.
 */

import { registerAs } from '@nestjs/config';

export interface TelegramConfig {
  enabled: boolean;
  botToken?: string;
  chatId?: string;
  apiBaseUrl: string;
  timeoutMs: number;
}

function readBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return fallback;
}

function readPositiveInt(value: unknown, fallback: number): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.floor(parsed);
}

export const telegramConfig = registerAs<TelegramConfig>('telegram', () => {
  const env = process.env as unknown as Record<string, unknown>;
  const botToken =
    typeof env.TELEGRAM_BOT_TOKEN === 'string' && env.TELEGRAM_BOT_TOKEN.trim().length > 0
      ? env.TELEGRAM_BOT_TOKEN.trim()
      : undefined;
  const chatId =
    typeof env.TELEGRAM_CHAT_ID === 'string' && env.TELEGRAM_CHAT_ID.trim().length > 0
      ? env.TELEGRAM_CHAT_ID.trim()
      : undefined;
  const apiBaseUrl =
    typeof env.TELEGRAM_API_BASE_URL === 'string' && env.TELEGRAM_API_BASE_URL.trim().length > 0
      ? env.TELEGRAM_API_BASE_URL.trim().replace(/\/+$/, '')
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
