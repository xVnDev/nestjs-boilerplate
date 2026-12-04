/**
 * @file Typed Slack notifier configuration slice.
 */

import { registerAs } from '@nestjs/config';

export interface SlackConfig {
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

export const slackConfig = registerAs<SlackConfig>('slack', () => {
  const env = process.env as unknown as Record<string, unknown>;
  const webhookUrl =
    typeof env.SLACK_WEBHOOK_URL === 'string' && env.SLACK_WEBHOOK_URL.trim().length > 0
      ? env.SLACK_WEBHOOK_URL.trim()
      : undefined;

  return {
    enabled: readBoolean(env.SLACK_ENABLED, false),
    webhookUrl,
    timeoutMs: readPositiveInt(env.SLACK_TIMEOUT_MS, 5000),
  };
});

export const SLACK_CONFIG = slackConfig.KEY;
