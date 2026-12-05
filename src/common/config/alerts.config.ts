/**
 * @file Typed alerts configuration slice.
 */

import { registerAs } from '@nestjs/config';

export type AlertChannel = 'telegram' | 'slack' | 'discord' | 'email';
export type AlertSeverity = 'info' | 'warning' | 'error' | 'critical';

export interface AlertsConfig {
  enabled: boolean;
  channels: AlertChannel[];
  dedupeWindowMs: number;
  severityByEvent: Record<string, AlertSeverity>;
  emailTo?: string;
  emailLocale: string;
}

const ALL_CHANNELS: AlertChannel[] = ['telegram', 'slack', 'discord', 'email'];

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

function readChannels(value: unknown): AlertChannel[] {
  if (typeof value !== 'string' || value.trim().length === 0) return ['email'];
  const items = value
    .split(',')
    .map((v) => v.trim().toLowerCase())
    .filter((v): v is AlertChannel => (ALL_CHANNELS as string[]).includes(v));
  return items.length > 0 ? Array.from(new Set(items)) : ['email'];
}

export const alertsConfig = registerAs<AlertsConfig>('alerts', () => {
  const env = process.env as unknown as Record<string, unknown>;
  const emailTo =
    typeof env.ALERT_EMAIL_TO === 'string' &&
    env.ALERT_EMAIL_TO.trim().length > 0
      ? env.ALERT_EMAIL_TO.trim()
      : undefined;
  const emailLocale =
    typeof env.MAIL_DEFAULT_LOCALE === 'string' &&
    env.MAIL_DEFAULT_LOCALE.trim().length > 0
      ? env.MAIL_DEFAULT_LOCALE.trim()
      : 'en';
  return {
    enabled: readBoolean(env.ALERTS_ENABLED, false),
    channels: readChannels(env.ALERTS_CHANNELS),
    dedupeWindowMs: readPositiveInt(env.ALERTS_DEDUPE_WINDOW_MS, 60000),
    severityByEvent: {
      'breaker.open': 'critical',
      'lockout.triggered': 'warning',
      'rate_limit.rejected': 'warning',
      default: 'info',
    },
    emailTo,
    emailLocale,
  };
});

export const ALERTS_CONFIG = alertsConfig.KEY;
