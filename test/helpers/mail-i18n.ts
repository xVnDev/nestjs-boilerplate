import { Test } from '@nestjs/testing';
import { I18nModule, I18nService } from '@nestjs/i18n';
import { i18nOptions } from '../../src/config/i18n.config.js';

/**
 * A real `I18nService` over the app's catalogs, for specs that render mail.
 *
 * Mail classes inject the service, so a unit test that instantiates one needs
 * the same catalogs the app loads. The module is global, so this is the only
 * provider needed, and it fails like the app when a subject key is missing.
 */
export async function createMailI18n(): Promise<I18nService> {
  const moduleRef = await Test.createTestingModule({
    imports: [I18nModule.forRoot(i18nOptions())],
  }).compile();

  return moduleRef.get<I18nService>(I18nService);
}
