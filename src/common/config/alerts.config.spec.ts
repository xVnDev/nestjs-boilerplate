import { describe, expect, it } from 'vitest';
import { alertsConfig } from './alerts.config.js';
import type { AlertsConfig } from './alerts.config.js';

const read = (): AlertsConfig => alertsConfig() as unknown as AlertsConfig;

describe('alertsConfig', () => {
  it('returns defaults', () => {
    const old = { ...process.env };
    delete process.env.ALERTS_ENABLED;
    delete process.env.ALERTS_CHANNELS;
    delete process.env.ALERTS_DEDUPE_WINDOW_MS;
    delete process.env.ALERT_EMAIL_TO;
    delete process.env.MAIL_DEFAULT_LOCALE;
    try {
      const cfg = read();
      expect(cfg.enabled).toBe(false);
      expect(cfg.channels).toEqual(['email']);
      expect(cfg.dedupeWindowMs).toBe(60000);
      expect(cfg.severityByEvent['breaker.open']).toBe('critical');
      expect(cfg.emailTo).toBeUndefined();
      expect(cfg.emailLocale).toBe('en');
    } finally {
      process.env = old;
    }
  });

  it('reads configured channels and email settings', () => {
    const old = { ...process.env };
    process.env.ALERTS_ENABLED = 'true';
    process.env.ALERTS_CHANNELS = 'telegram,slack,telegram,invalid';
    process.env.ALERTS_DEDUPE_WINDOW_MS = '5000';
    process.env.ALERT_EMAIL_TO = ' ops@example.test ';
    process.env.MAIL_DEFAULT_LOCALE = ' fr ';
    try {
      const cfg = read();
      expect(cfg.enabled).toBe(true);
      expect(cfg.channels).toEqual(['telegram', 'slack']);
      expect(cfg.dedupeWindowMs).toBe(5000);
      expect(cfg.emailTo).toBe('ops@example.test');
      expect(cfg.emailLocale).toBe('fr');
    } finally {
      process.env = old;
    }
  });

  it('handles false/invalid values', () => {
    const old = { ...process.env };
    process.env.ALERTS_ENABLED = 'nope';
    process.env.ALERTS_CHANNELS = ' , , ';
    process.env.ALERTS_DEDUPE_WINDOW_MS = '-1';
    process.env.ALERT_EMAIL_TO = '   ';
    process.env.MAIL_DEFAULT_LOCALE = '   ';
    try {
      const cfg = read();
      expect(cfg.enabled).toBe(false);
      expect(cfg.channels).toEqual(['email']);
      expect(cfg.dedupeWindowMs).toBe(60000);
      expect(cfg.emailTo).toBeUndefined();
      expect(cfg.emailLocale).toBe('en');
    } finally {
      process.env = old;
    }
  });

  it('reads explicit false', () => {
    const old = { ...process.env };
    process.env.ALERTS_ENABLED = 'false';
    try {
      expect(read().enabled).toBe(false);
    } finally {
      process.env = old;
    }
  });
});
