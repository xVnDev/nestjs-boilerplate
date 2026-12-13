import { Controller, Get, Param, Query, Redirect } from '@nestjs/common';
import { OidcService, Public } from '@nestjs/authentication';
import { ApiFoundResponse } from '@nestjs/swagger';
import {
  ApiNotFoundError,
  ApiUnauthorizedError,
} from '../../../common/openapi/api-error-responses.js';

/**
 * Sign-in with an OIDC provider, as two routes of the app's own: a login that
 * redirects the browser to the provider and the callback it comes back to.
 * The transaction (PKCE verifier, nonce, return path) stays server-side.
 */
@Public()
@Controller('auth/oidc')
export class OidcController {
  constructor(private readonly oidcService: OidcService) {}

  /**
   * "Sign in with Google" links here. With `?link=true`, "Connect Google"
   * links the provider to the signed-in customer instead.
   */
  @Get(':provider/login')
  @Redirect()
  @ApiFoundResponse({ description: 'Redirects to the provider.' })
  @ApiNotFoundError({ description: 'Provider is not configured.' })
  login(
    @Param('provider') provider: string,
    @Query('redirectTo') redirectTo?: string,
    @Query('link') link?: string,
  ) {
    return this.oidcService.start(provider, {
      redirectTo,
      link: link === 'true',
    });
  }

  /** Where the provider sends the browser back. */
  @Get(':provider/callback')
  @Redirect()
  @ApiFoundResponse({ description: 'Redirects back into the app.' })
  @ApiUnauthorizedError({ description: 'Invalid or expired login.' })
  @ApiNotFoundError({ description: 'Provider is not configured.' })
  callback(
    @Param('provider') provider: string,
    @Query() query: Record<string, string>,
  ) {
    return this.oidcService.finish(provider, query);
  }
}
