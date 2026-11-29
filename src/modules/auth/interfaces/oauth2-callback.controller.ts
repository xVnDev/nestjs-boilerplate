/**
 * @file Thin OAuth2 callback controller.
 */

import { Controller, Get, Inject, Req, UseGuards } from '@nestjs/common';
import { TOKEN_ISSUER } from '../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../shared/ports/token-issuer.port.js';
import { OAuth2AuthGuard } from '../guards/oauth2-auth.guard.js';
import { LinkOrCreateUserUseCase } from '../use-cases/link-or-create-user.use-case.js';
import type { StandardProfile } from '../domain/oauth2/standard-profile.js';
import type { TokenPayload } from '../../shared/ports/token-issuer.port.js';

@Controller('auth/oauth2')
export class OAuth2CallbackController {
  public constructor(
    private readonly linkOrCreate: LinkOrCreateUserUseCase,
    @Inject(TOKEN_ISSUER) private readonly tokenIssuer: TokenIssuer,
  ) {}

  @Get('callback')
  @UseGuards(OAuth2AuthGuard)
  public async callback(@Req() req: { user: StandardProfile }) {
    return this.handle(req);
  }

  public async handleCallback(@Req() req: { user: StandardProfile }) {
    return this.handle(req);
  }

  public async handle(@Req() req: { user: StandardProfile }) {
    const user = await this.linkOrCreate.execute(req.user);
    const payload: TokenPayload = {
      sub: user.sub.toString(),
      userId: user.id,
      email: user.email,
      roles: user.roles ?? [],
    };

    const issuer = this.tokenIssuer as any;
    if (typeof issuer.issue === 'function') {
      return issuer.issue(payload);
    }
    const accessToken = await this.tokenIssuer.issueAccessToken(payload);
    const refreshToken = await this.tokenIssuer.issueRefreshToken(payload);
    return { accessToken, refreshToken };
  }
}
