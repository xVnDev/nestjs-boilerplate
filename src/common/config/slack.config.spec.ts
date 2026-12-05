import { describe, expect, it } from 'vitest';
import { slackConfig } from './slack.config.js';
import type { SlackConfig } from './slack.config.js';

const read = (): SlackConfig => slackConfig() as unknown as SlackConfig;

describe('slackConfig', () => {
  it('returns defaults', () => {
    const old = { ...process.env };
    delete process.env.SLACK_ENABLED;
    delete process.env.SLACK_WEBHOOK_URL;
    delete process.env.SLACK_TIMEOUT_MS;
    try {
      const cfg = read();
      expect(cfg).toEqual({
        enabled: false,
        webhookUrl: undefined,
        timeoutMs: 5000,
      });
    } finally {
      process.env = old;
    }
  });

  it('reads configured values', () => {
    const old = { ...process.env };
    process.env.SLACK_ENABLED = '1';
    process.env.SLACK_WEBHOOK_URL = ' https://hooks.slack.test/x ';
    process.env.SLACK_TIMEOUT_MS = '2000';
    try {
      const cfg = read();
      expect(cfg).toEqual({
        enabled: true,
        webhookUrl: 'https://hooks.slack.test/x',
        timeoutMs: 2000,
      });
    } finally {
      process.env = old;
    }
  });

  it('handles invalid values', () => {
    const old = { ...process.env };
    process.env.SLACK_ENABLED = 'maybe';
    process.env.SLACK_TIMEOUT_MS = '0';
    try {
      const cfg = read();
      expect(cfg.enabled).toBe(false);
      expect(cfg.timeoutMs).toBe(5000);
    } finally {
      process.env = old;
    }
  });

  it('accepts explicit false/0 values', () => {
    const old = { ...process.env };
    process.env.SLACK_ENABLED = 'false';
    process.env.SLACK_WEBHOOK_URL = 'https://hooks.slack.test/x';
    process.env.SLACK_TIMEOUT_MS = '1500';
    try {
      const cfg = read();
      expect(cfg.enabled).toBe(false);
      expect(cfg.webhookUrl).toBe('https://hooks.slack.test/x');
      expect(cfg.timeoutMs).toBe(1500);
    } finally {
      process.env = old;
    }
  });
});
