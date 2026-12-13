import type { PasswordPolicyConfig } from '../../../config/password-policy.config.js';
import {
  PasswordPolicyService,
  type PasswordPolicyResult,
} from './password-policy.service.js';

const policy = (overrides: Partial<PasswordPolicyConfig> = {}) => ({
  minLength: 12,
  maxLength: 128,
  breachCheck: {
    enabled: true,
    failOpen: true,
    cacheTtlMs: 86_400_000,
    timeoutMs: 2_000,
  },
  ...overrides,
});

const createService = (overrides: Partial<PasswordPolicyConfig> = {}) =>
  new PasswordPolicyService(policy(overrides));

const codes = (result: PasswordPolicyResult): string[] =>
  result.ok ? [] : result.errors.map((error) => error.code);

describe('PasswordPolicyService', () => {
  describe('length', () => {
    it('accepts the shortest password the policy allows', () => {
      expect(createService().validate('a'.repeat(12))).toEqual({
        ok: true,
        password: 'a'.repeat(12),
      });
    });

    it('refuses one code point less than the minimum', () => {
      const result = createService().validate('a'.repeat(11));

      expect(codes(result)).toEqual(['auth.password.tooShort']);
      expect(result).toMatchObject({
        errors: [{ params: { minimum: 12, maximum: 128, length: 11 } }],
      });
    });

    it('accepts the longest password the policy allows', () => {
      expect(createService().validate('a'.repeat(128))).toMatchObject({
        ok: true,
      });
    });

    it('refuses one code point more than the maximum', () => {
      const result = createService().validate('a'.repeat(129));

      expect(codes(result)).toEqual(['auth.password.tooLong']);
      expect(result).toMatchObject({
        errors: [{ params: { length: 129 } }],
      });
    });

    it('reads its bounds from the configuration', () => {
      const service = createService({ minLength: 20, maxLength: 64 });

      expect(codes(service.validate('a'.repeat(19)))).toEqual([
        'auth.password.tooShort',
      ]);
      expect(
        service.validate('a'.repeat(20)),
        'the configured minimum',
      ).toMatchObject({ ok: true });
      expect(service.validate('a'.repeat(64))).toMatchObject({ ok: true });
      expect(codes(service.validate('a'.repeat(65)))).toEqual([
        'auth.password.tooLong',
      ]);
    });

    it('counts code points, not UTF-16 units', () => {
      const service = createService();

      // Each emoji is one code point but two UTF-16 units, so a string-length
      // check would accept eleven of them.
      expect(codes(service.validate('😀'.repeat(11)))).toEqual([
        'auth.password.tooShort',
      ]);
      expect(service.validate('😀'.repeat(12))).toMatchObject({ ok: true });
    });
  });

  describe('normalization', () => {
    it('returns the NFKC form to hash', () => {
      // Full-width letters are compatibility characters: NFKC folds them to
      // ASCII, which is what gets hashed.
      const result = createService().validate('Ａ'.repeat(12));

      expect(result).toEqual({ ok: true, password: 'A'.repeat(12) });
    });

    it('counts a combining accent once', () => {
      // Twelve `e` + combining acute pairs are twenty-four code points before
      // NFKC and twelve after it, so the password is long enough.
      const decomposed = 'e\u0301'.repeat(12);

      expect(createService().validate(decomposed)).toEqual({
        ok: true,
        password: 'é'.repeat(12),
      });
    });

    it('normalizes an already canonical password to itself', () => {
      const service = createService();
      const password = 'correct horse battery';

      expect(service.normalize(password)).toBe(password);
      expect(service.normalize(service.normalize(password))).toBe(password);
    });
  });

  describe('whitespace', () => {
    it('refuses a leading space instead of trimming it', () => {
      const result = createService().validate(' correct horse');

      expect(codes(result)).toEqual(['auth.password.whitespace']);
      expect(result).toMatchObject({ errors: [{ params: { length: 14 } }] });
    });

    it('refuses a trailing space instead of trimming it', () => {
      expect(codes(createService().validate('correct horse '))).toEqual([
        'auth.password.whitespace',
      ]);
    });

    it('allows spaces inside a passphrase', () => {
      expect(createService().validate('correct horse battery')).toMatchObject({
        ok: true,
      });
    });

    it('treats a non-breaking space at the edge as whitespace', () => {
      expect(
        codes(createService().validate(`\u00a0${'a'.repeat(12)}`)),
      ).toEqual(['auth.password.whitespace']);
    });

    it('reports the whitespace and the length together', () => {
      expect(codes(createService().validate(` ${'a'.repeat(129)}`))).toEqual([
        'auth.password.whitespace',
        'auth.password.tooLong',
      ]);
    });
  });

  describe('missing input', () => {
    it('refuses an empty password', () => {
      const result = createService().validate('');

      expect(result).toEqual({
        ok: false,
        errors: [
          {
            code: 'auth.password.required',
            params: { minimum: 12, maximum: 128, length: 0 },
          },
        ],
      });
    });

    it('refuses a password made only of spaces', () => {
      expect(codes(createService().validate('    '))).toEqual([
        'auth.password.required',
      ]);
    });

    it('refuses a password made only of a non-breaking space', () => {
      expect(codes(createService().validate('\u00a0'))).toEqual([
        'auth.password.required',
      ]);
    });
  });
});
