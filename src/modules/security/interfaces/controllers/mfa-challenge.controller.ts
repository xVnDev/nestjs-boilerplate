import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MfaChallengeService } from '../../application/use-cases/mfa-challenge.service.js';
import type { TotpPort } from '../../domain/ports/totp.port.js';
import type { TotpSecretStorePort } from '../../domain/ports/totp-secret-store.port.js';
import { TOTP } from '../../domain/ports/totp.port.js';
import { TOTP_SECRET_STORE } from '../../domain/ports/totp-secret-store.port.js';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import { USER_REPOSITORY } from '../../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';
import { TOKEN_ISSUER } from '../../../shared/ports/tokens.js';
import { buildIssuedTokens } from '../../../auth/use-cases/token-utils.js';
import { VerifyTotpDto } from '../dto/verify-totp.dto.js';

@ApiTags('mfa')
@Controller('mfa')
export class MfaChallengeController {
  public constructor(
    private readonly challengeService: MfaChallengeService,
    @Inject(TOTP) private readonly totp: TotpPort,
    @Inject(TOTP_SECRET_STORE) private readonly store: TotpSecretStorePort,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TOKEN_ISSUER) private readonly issuer: TokenIssuer,
  ) {}

  @Post('totp/verify')
  @HttpCode(200)
  public async verify(
    @Body() dto?: VerifyTotpDto,
  ): Promise<any> {
    const body = dto ?? {};
    const challengeToken =
      body.challenge ?? body.challengeToken ?? body.mfaToken ?? '';
    const code = body.token ?? body.code ?? '';

    const userId = this.challengeService.consume(String(challengeToken));
    if (!userId) {
      throw new BadRequestException();
    }

    const enrollment = await this.store.findByUser(userId);
    if (!enrollment || !enrollment.enabled) {
      throw new BadRequestException();
    }
    const valid = await this.totp.verify(String(code), enrollment.secret);
    if (!valid) {
      throw new BadRequestException();
    }

    const user: any = await (this.users as any).findById?.(userId);
    const session = (globalThis as any).crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
    const tokenId = Math.random().toString(36).slice(2);
    const payload = {
      sub: user?.sub?.toString?.() ?? String(userId),
      userId,
      email: user?.email,
      roles: Array.isArray(user?.roles) ? user.roles : [],
      jti: tokenId,
      sid: session,
    };
    const accessToken = await this.issuer.issueAccessToken(payload as any);
    const refreshToken = await this.issuer.issueRefreshToken(payload as any);
    const tokens = buildIssuedTokens(accessToken, refreshToken);
    return { accessToken, refreshToken, tokens, challengeToken: null };
  }
}