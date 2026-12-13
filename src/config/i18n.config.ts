import { registerAs } from '@nestjs/config';
import {
  AcceptLanguageLocaleResolver,
  HeaderLocaleResolver,
  JsonI18nLoader,
  QueryLocaleResolver,
} from '@nestjs/i18n';
import type { I18nForRootOptions } from '@nestjs/i18n';
import { join } from 'node:path';

/**
 * Internationalization options for every response the app sends.
 *
 * Catalogs live in `src/i18n/<locale>/<namespace>.json`, so `en/common.json`
 * holds the keys under `common.*`. The locale is resolved per request from
 * `?lang`, then `x-lang`, then `Accept-Language`, and falls back to
 * `defaultLocale` outside a request (cron jobs, queue consumers).
 *
 * Missing keys fail loudly outside production and fall back to the default
 * locale in production, where a request must not break over a translation.
 *
 * @see https://docs.nestjs.com/application/i18n
 */
export const i18nOptions = (): I18nForRootOptions => {
  const env = process.env.NODE_ENV ?? 'development';
  const supportedLocales = (process.env.I18N_SUPPORTED_LOCALES ?? 'en,vi,pl')
    .split(',')
    .map((locale) => locale.trim())
    .filter(Boolean);

  return {
    defaultLocale: process.env.I18N_DEFAULT_LOCALE || 'en',
    supportedLocales: supportedLocales.length > 0 ? supportedLocales : ['en'],
    loader: new JsonI18nLoader({
      path: join(import.meta.dirname, '..', 'i18n'),
      // Reload catalogs on change while developing; interpreters edit JSON.
      watch: env !== 'production',
    }),
    resolvers: [
      new QueryLocaleResolver('lang'),
      new HeaderLocaleResolver('x-lang'),
      new AcceptLanguageLocaleResolver(),
    ],
    missingKey: env === 'production' ? 'fallback' : 'throw',
  };
};

export const i18nConfig = registerAs('i18n', i18nOptions);
