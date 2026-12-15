import type { JsonI18nLoader } from '@nestjs/i18n';
import { i18nOptions } from '../config/i18n.config.js';

const locales = ['en', 'pl', 'vi'];

const namespaces = ['auth', 'common', 'errors', 'mail', 'validation'];

/** A catalog: nested objects whose leaves are the translated messages. */
type Catalog = { [key: string]: string | Catalog };

/** Every catalog, by locale and then by namespace. */
type Catalogs = Record<string, Record<string, Catalog>>;

async function loadCatalogs(): Promise<Catalogs> {
  const loader = i18nOptions().loader as JsonI18nLoader;

  return (await loader.load()) as Catalogs;
}

/** Every dot-separated key a catalog holds, such as `mail.verifyEmail.subject`. */
function catalogKeys(catalog: Catalog, prefix = ''): string[] {
  return Object.entries(catalog)
    .flatMap(([key, value]) =>
      typeof value === 'string'
        ? [`${prefix}${key}`]
        : catalogKeys(value, `${prefix}${key}.`),
    )
    .sort();
}

/** The message of every key, flattened to `key -> message`. */
function messages(catalog: Catalog, prefix = ''): Map<string, string> {
  const leaves = new Map<string, string>();

  for (const [key, value] of Object.entries(catalog)) {
    const path = `${prefix}${key}`;
    if (typeof value === 'string') {
      leaves.set(path, value);
    } else {
      for (const [leaf, message] of messages(value, `${path}.`)) {
        leaves.set(leaf, message);
      }
    }
  }

  return leaves;
}

/** The `{slot}` names a message fills, sorted. */
function slots(message: string): string[] {
  return [...message.matchAll(/\{([a-zA-Z]+)\}/g)]
    .map((match) => match[1] ?? '')
    .sort();
}

describe('i18n catalogs', () => {
  it('loads every namespace for every locale through the configured loader', async () => {
    const catalogs = await loadCatalogs();

    expect(Object.keys(catalogs).sort()).toEqual(locales);

    for (const locale of locales) {
      expect(Object.keys(catalogs[locale]).sort()).toEqual(namespaces);
    }
  });

  it('keeps the greeting in the language of its locale', async () => {
    const catalogs = await loadCatalogs();

    expect(catalogs.en.common).toMatchObject({ greeting: 'Hello, {name}!' });
    expect(catalogs.pl.common).toMatchObject({ greeting: 'Cześć, {name}!' });
    expect(catalogs.vi.common).toMatchObject({ greeting: 'Xin chào, {name}!' });
  });

  it('holds every key of the default locale in the other locales', async () => {
    const catalogs = await loadCatalogs();

    for (const namespace of namespaces) {
      const reference = catalogKeys(catalogs.en[namespace]);

      for (const locale of locales) {
        expect(
          catalogKeys(catalogs[locale][namespace]),
          `${locale}/${namespace}`,
        ).toEqual(reference);
      }
    }
  });

  it('names the same placeholders in every locale', async () => {
    const catalogs = await loadCatalogs();

    for (const namespace of namespaces) {
      const reference = messages(catalogs.en[namespace]);

      for (const locale of locales) {
        const translated = messages(catalogs[locale][namespace]);

        for (const [key, message] of reference) {
          expect(
            slots(translated.get(key) ?? ''),
            `${locale}/${namespace}:${key}`,
          ).toEqual(slots(message));
        }
      }
    }
  });

  it('leaves no message empty', async () => {
    const catalogs = await loadCatalogs();

    for (const locale of locales) {
      for (const namespace of namespaces) {
        for (const [key, message] of messages(catalogs[locale][namespace])) {
          expect(message.trim(), `${locale}/${namespace}:${key}`).not.toBe('');
        }
      }
    }
  });

  it('names every key the app refers to', async () => {
    const catalogs = await loadCatalogs();

    const required = {
      auth: [
        'errors.missing_credentials',
        'password.breached',
        'password.checkUnavailable',
        'password.required',
        'password.tooLong',
        'password.tooShort',
        'password.whitespace',
      ],
      errors: [
        'http.400',
        'http.401',
        'http.403',
        'http.404',
        'http.409',
        'http.422',
        'http.429',
        'http.500',
        'http.503',
        'http.unknown',
      ],
      mail: [
        'accountLocked.subject',
        'apiKeyCreated.subject',
        'emailChanged.subject',
        'emailChangedOld.subject',
        'magicLink.subject',
        'newSignIn.subject',
        'passwordChanged.subject',
        'passwordReset.subject',
        'verifyEmail.subject',
      ],
      validation: [
        'email.invalid',
        'failed',
        'invalid_type',
        'invalid_value',
        'mfa.codeOrRecovery',
        'too_big.array',
        'too_big.number',
        'too_big.string',
        'too_small.array',
        'too_small.number',
        'too_small.string',
        'unrecognized_keys',
        'url.invalid',
      ],
    } as const;

    for (const locale of locales) {
      for (const [namespace, keys] of Object.entries(required)) {
        expect(
          catalogKeys(catalogs[locale][namespace]),
          `${locale}/${namespace}`,
        ).toEqual(expect.arrayContaining([...keys]));
      }
    }
  });
});
