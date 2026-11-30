import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  Post,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { RecoveryCodePort } from '../../domain/ports/recovery-code.port.js';
import { RECOVERY_CODE } from '../../domain/ports/recovery-code.port.js';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import { USER_REPOSITORY } from '../../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';
import { TOKEN_ISSUER } from '../../../shared/ports/tokens.js';
import { MfaChallengeService } from '../../application/use-cases/mfa-challenge.service.js';
import { buildIssuedTokens } from '../../../auth/use-cases/token-utils.js';
import { VerifyRecoveryCodeUseCase } from '../../application/use-cases/verify-recovery-code.use-case.js';

@ApiTags('mfa')
@Controller('mfa/recovery')
export class RecoveryCodeController {
  public constructor(
    private readonly verifyUseCase: VerifyRecoveryCodeUseCase,
    @Inject(RECOVERY_CODE) private readonly recovery: RecoveryCodePort,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TOKEN_ISSUER) private readonly issuer: TokenIssuer,
    private readonly challengeService: MfaChallengeService,
  ) {}

  @Post('verify')
  @HttpCode(200)
  public async verify(@Body() dto?: any): Promise<any> {
    const body = dto ?? {};
    const challengeToken =
      body.challenge ?? body.challengeToken ?? body.mfaToken ?? '';
    const code = body.code ?? body.recoveryCode ?? body.token ?? '';

    const userId = this.challengeService.consume(String(challengeToken));
    if (!userId) {
      throw new BadRequestException();
    }

    const result: any = await this.verifyUseCase.execute({ userId, code });
    if (result.kind !== 'consumed') {
      throw new BadRequestException();
    }

    const user: any = await (this.users as any).findById?.(userId);
    const session = Math.random().toString(36).slice(2);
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
    return { accessToken, refreshToken, tokens };
  }

  @Post('regenerate')
  @HttpCode(200)
  public async regenerate(@Body() dto?: any, @Req() req?: any): Promise<any> {
    const body = dto ?? {};
    const userId =
      req?.user?.userId ?? req?.user?.id ?? body.userId ?? body.id ?? '';
    if (!userId) throw new BadRequestException();
    await this.recovery.invalidate(String(userId));
    const codes = await this.recovery.issue(String(userId), 10);
    return { recoveryCodes: codes };
  }
}