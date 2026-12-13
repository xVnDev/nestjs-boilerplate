import type { JsonI18nLoader } from '@nestjs/i18n';
import { i18nOptions } from '../config/i18n.config.js';

const locales = ['en', 'pl', 'vi'];

const namespaces = ['auth', 'common', 'errors', 'mail', 'validation'];

describe('i18n catalogs', () => {
  it('loads every namespace for every locale through the configured loader', async () => {
    const loader = i18nOptions().loader as JsonI18nLoader;

    const catalogs = await loader.load();

    expect(Object.keys(catalogs).sort()).toEqual(locales);

    for (const locale of locales) {
      expect(Object.keys(catalogs[locale]).sort()).toEqual(namespaces);
    }
  });

  it('keeps the greeting in the language of its locale', async () => {
    const loader = i18nOptions().loader as JsonI18nLoader;

    const catalogs = await loader.load();

    expect(catalogs.en.common).toMatchObject({ greeting: 'Hello, {name}!' });
    expect(catalogs.pl.common).toMatchObject({ greeting: 'Cześć, {name}!' });
    expect(catalogs.vi.common).toMatchObject({ greeting: 'Xin chào, {name}!' });
  });
});
