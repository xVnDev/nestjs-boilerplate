import { ZodError } from 'zod';
import {
  passwordMinLengthFloor,
  passwordPolicyConfig,
  type PasswordPolicyConfig,
} from './password-policy.config.js';

const loadConfig = () => passwordPolicyConfig() as PasswordPolicyConfig;

const originalEnv = process.env;

const envKeys = [
  'AUTH_PASSWORD_MIN_LENGTH',
  'AUTH_PASSWORD_MAX_LENGTH',
  'AUTH_PASSWORD_BREACH_CHECK',
  'AUTH_PASSWORD_BREACH_FAIL_OPEN',
  'AUTH_PASSWORD_BREACH_CACHE_TTL_MS',
  'AUTH_PASSWORD_BREACH_TIMEOUT_MS',
] as const;

describe('passwordPolicyConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('defaults', () => {
    it('asks for twelve code points at most a hundred and twenty-eight', () => {
      expect(loadConfig()).toEqual({
        minLength: 12,
        maxLength: 128,
        breachCheck: {
          enabled: true,
          failOpen: true,
          cacheTtlMs: 86_400_000,
          timeoutMs: 2_000,
        },
      });
    });
  });

  describe('overrides', () => {
    it('reads lengths and the breach settings from the environment', () => {
      process.env.AUTH_PASSWORD_MIN_LENGTH = '16';
      process.env.AUTH_PASSWORD_MAX_LENGTH = '256';
      process.env.AUTH_PASSWORD_BREACH_CHECK = 'off';
      process.env.AUTH_PASSWORD_BREACH_FAIL_OPEN = 'false';
      process.env.AUTH_PASSWORD_BREACH_CACHE_TTL_MS = '60000';
      process.env.AUTH_PASSWORD_BREACH_TIMEOUT_MS = '500';

      expect(loadConfig()).toEqual({
        minLength: 16,
        maxLength: 256,
        breachCheck: {
          enabled: false,
          failOpen: false,
          cacheTtlMs: 60_000,
          timeoutMs: 500,
        },
      });
    });
  });

  describe('validation', () => {
    it(`refuses a minimum under the ${passwordMinLengthFloor}-code-point floor`, () => {
      process.env.AUTH_PASSWORD_MIN_LENGTH = String(passwordMinLengthFloor - 1);

      expect(loadConfig).toThrow(ZodError);
    });

    it('refuses a maximum shorter than the minimum', () => {
      process.env.AUTH_PASSWORD_MIN_LENGTH = '20';
      process.env.AUTH_PASSWORD_MAX_LENGTH = '16';

      expect(loadConfig).toThrow(ZodError);
    });

    it('refuses a length that is not a number', () => {
      process.env.AUTH_PASSWORD_MIN_LENGTH = 'twelve';

      expect(loadConfig).toThrow(ZodError);
    });

    it('refuses a non-positive cache lifetime', () => {
      process.env.AUTH_PASSWORD_BREACH_CACHE_TTL_MS = '0';

      expect(loadConfig).toThrow(ZodError);
    });
  });
});
