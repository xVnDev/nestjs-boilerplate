import { OidcController } from './controllers/oidc.controller.js';
import { AccountLinker } from './handlers/account-linker.handler.js';
import { OidcModule } from './oidc.module.js';

describe('OidcModule', () => {
  it('registers the OIDC routes and the account linker', () => {
    expect(Reflect.getMetadata('controllers', OidcModule)).toEqual([
      OidcController,
    ]);
    expect(Reflect.getMetadata('providers', OidcModule)).toEqual([
      AccountLinker,
    ]);
  });
});
