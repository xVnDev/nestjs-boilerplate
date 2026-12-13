import { ZodError } from 'zod';
import {
  durationToMs,
  loginAttemptsConfig,
  type LoginAttemptsConfig,
} from './login-attempts.config.js';

const loadConfig = () => loginAttemptsConfig() as LoginAttemptsConfig;

const originalEnv = process.env;

const envKeys = [
  'AUTH_LOGIN_MAX_ATTEMPTS',
  'AUTH_LOGIN_WINDOW',
  'AUTH_LOGIN_LOCKOUT_TTL',
  'AUTH_LOGIN_BACKOFF_BASE_MS',
  'AUTH_LOGIN_STUFFING_MAX_ACCOUNTS',
  'AUTH_LOGIN_STUFFING_WINDOW',
] as const;

describe('loginAttemptsConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('defaults', () => {
    it('blocks after five failures in fifteen minutes', () => {
      expect(loadConfig()).toEqual({
        maxAttempts: 5,
        windowMs: 900_000,
        lockoutMs: 900_000,
        backoffBaseMs: 500,
        stuffingMaxAccounts: 10,
        stuffingWindowMs: 3_600_000,
      });
    });
  });

  describe('overrides', () => {
    it('reads the limits and durations from the environment', () => {
      process.env.AUTH_LOGIN_MAX_ATTEMPTS = '3';
      process.env.AUTH_LOGIN_WINDOW = '5m';
      process.env.AUTH_LOGIN_LOCKOUT_TTL = '1h';
      process.env.AUTH_LOGIN_BACKOFF_BASE_MS = '0';
      process.env.AUTH_LOGIN_STUFFING_MAX_ACCOUNTS = '25';
      process.env.AUTH_LOGIN_STUFFING_WINDOW = '6h';

      expect(loadConfig()).toEqual({
        maxAttempts: 3,
        windowMs: 300_000,
        lockoutMs: 3_600_000,
        backoffBaseMs: 0,
        stuffingMaxAccounts: 25,
        stuffingWindowMs: 21_600_000,
      });
    });
  });

  describe('validation', () => {
    it('refuses a limit that is not a positive integer', () => {
      process.env.AUTH_LOGIN_MAX_ATTEMPTS = '0';

      expect(loadConfig).toThrow(ZodError);
    });

    it('refuses a duration without a unit', () => {
      process.env.AUTH_LOGIN_WINDOW = '15';

      expect(loadConfig).toThrow(ZodError);
    });

    it('refuses a negative backoff', () => {
      process.env.AUTH_LOGIN_BACKOFF_BASE_MS = '-1';

      expect(loadConfig).toThrow(ZodError);
    });

    it('refuses a stuffing threshold that is not a positive integer', () => {
      process.env.AUTH_LOGIN_STUFFING_MAX_ACCOUNTS = '0';

      expect(loadConfig).toThrow(ZodError);
    });

    it('refuses a stuffing window without a unit', () => {
      process.env.AUTH_LOGIN_STUFFING_WINDOW = '60';

      expect(loadConfig).toThrow(ZodError);
    });
  });
});

describe('durationToMs', () => {
  it('converts every accepted unit', () => {
    expect(durationToMs('500ms')).toBe(500);
    expect(durationToMs('2s')).toBe(2_000);
    expect(durationToMs('15m')).toBe(900_000);
    expect(durationToMs('1h')).toBe(3_600_000);
    expect(durationToMs('1d')).toBe(86_400_000);
    expect(durationToMs('1w')).toBe(604_800_000);
  });

  it('refuses a value the schema would not have accepted', () => {
    expect(() => durationToMs('soon')).toThrow('Unsupported duration: soon');
  });
});
