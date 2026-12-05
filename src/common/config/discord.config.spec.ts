import { describe, expect, it } from 'vitest';
import { discordConfig } from './discord.config.js';
import type { DiscordConfig } from './discord.config.js';

const read = (): DiscordConfig => discordConfig() as unknown as DiscordConfig;

describe('discordConfig', () => {
  it('returns defaults', () => {
    const old = { ...process.env };
    delete process.env.DISCORD_ENABLED;
    delete process.env.DISCORD_WEBHOOK_URL;
    delete process.env.DISCORD_TIMEOUT_MS;
    try {
      expect(read()).toEqual({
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
    process.env.DISCORD_ENABLED = 'true';
    process.env.DISCORD_WEBHOOK_URL = ' https://discord.test/hook ';
    process.env.DISCORD_TIMEOUT_MS = '2500';
    try {
      expect(read()).toEqual({
        enabled: true,
        webhookUrl: 'https://discord.test/hook',
        timeoutMs: 2500,
      });
    } finally {
      process.env = old;
    }
  });

  it('handles invalid values', () => {
    const old = { ...process.env };
    process.env.DISCORD_ENABLED = 'nope';
    process.env.DISCORD_TIMEOUT_MS = '-5';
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
    process.env.DISCORD_ENABLED = '0';
    process.env.DISCORD_WEBHOOK_URL = 'https://discord.test/hook';
    process.env.DISCORD_TIMEOUT_MS = '1500';
    try {
      const cfg = read();
      expect(cfg.enabled).toBe(false);
      expect(cfg.webhookUrl).toBe('https://discord.test/hook');
      expect(cfg.timeoutMs).toBe(1500);
    } finally {
      process.env = old;
    }
  });
});
