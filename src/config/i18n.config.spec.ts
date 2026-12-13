import {
  AcceptLanguageLocaleResolver,
  HeaderLocaleResolver,
  JsonI18nLoader,
  QueryLocaleResolver,
} from '@nestjs/i18n';
import { i18nOptions } from './i18n.config.js';

const originalEnv = process.env;

const envKeys = [
  'NODE_ENV',
  'I18N_DEFAULT_LOCALE',
  'I18N_SUPPORTED_LOCALES',
] as const;

describe('i18nConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to English, Vietnamese and Polish with request resolvers', () => {
    const options = i18nOptions();

    expect(options).toMatchObject({
      defaultLocale: 'en',
      supportedLocales: ['en', 'vi', 'pl'],
      missingKey: 'throw',
    });
    expect(options.loader).toBeInstanceOf(JsonI18nLoader);
    expect((options.loader as JsonI18nLoader).options.watch).toBe(true);
    expect(options.resolvers?.map((resolver) => resolver.constructor)).toEqual([
      QueryLocaleResolver,
      HeaderLocaleResolver,
      AcceptLanguageLocaleResolver,
    ]);
  });

  it('resolves Vietnamese from ?lang=vi', () => {
    const options = i18nOptions();
    const query = options.resolvers?.[0] as QueryLocaleResolver;

    expect(query.resolve({ query: { lang: 'vi' } } as never)).toBe('vi');
    expect(options.supportedLocales).toContain('vi');
  });

  it('reads the locales from the environment', () => {
    process.env.I18N_DEFAULT_LOCALE = 'pl';
    process.env.I18N_SUPPORTED_LOCALES = ' en, de ,fr ';

    expect(i18nOptions()).toMatchObject({
      defaultLocale: 'pl',
      supportedLocales: ['en', 'de', 'fr'],
    });
  });

  it('falls back to English when no supported locale is listed', () => {
    process.env.I18N_SUPPORTED_LOCALES = ' , ';
    expect(i18nOptions().supportedLocales).toEqual(['en']);
  });

  it('fails on missing keys and reloads catalogs outside production', () => {
    process.env.NODE_ENV = 'test';

    expect(i18nOptions()).toMatchObject({ missingKey: 'throw' });
    expect((i18nOptions().loader as JsonI18nLoader).options.watch).toBe(true);
  });

  it('falls back on missing keys and stops watching in production', () => {
    process.env.NODE_ENV = 'production';

    expect(i18nOptions()).toMatchObject({ missingKey: 'fallback' });
    expect((i18nOptions().loader as JsonI18nLoader).options.watch).toBe(false);
  });
});
