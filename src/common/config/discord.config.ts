/**
 * @file Typed Discord notifier configuration slice.
 */

import { registerAs } from '@nestjs/config';

export interface DiscordConfig {
  enabled: boolean;
  webhookUrl?: string;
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

export const discordConfig = registerAs<DiscordConfig>('discord', () => {
  const env = process.env as unknown as Record<string, unknown>;
  const webhookUrl =
    typeof env.DISCORD_WEBHOOK_URL === 'string' && env.DISCORD_WEBHOOK_URL.trim().length > 0
      ? env.DISCORD_WEBHOOK_URL.trim()
      : undefined;

  return {
    enabled: readBoolean(env.DISCORD_ENABLED, false),
    webhookUrl,
    timeoutMs: readPositiveInt(env.DISCORD_TIMEOUT_MS, 5000),
  };
});

export const DISCORD_CONFIG = discordConfig.KEY;
