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
import { RequestOtpUseCase } from '../../application/use-cases/request-otp.use-case.js';
import { VerifyOtpUseCase } from '../../application/use-cases/verify-otp.use-case.js';
import { RequestOtpDto } from '../dto/request-otp.dto.js';
import { VerifyOtpDto } from '../dto/verify-otp.dto.js';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import { USER_REPOSITORY } from '../../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';
import { TOKEN_ISSUER } from '../../../shared/ports/tokens.js';
import { buildIssuedTokens } from '../../../auth/use-cases/token-utils.js';

@ApiTags('mfa')
@Controller('mfa/otp')
export class OtpController {
  public constructor(
    private readonly requestUseCase: RequestOtpUseCase,
    private readonly verifyUseCase: VerifyOtpUseCase,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TOKEN_ISSUER) private readonly issuer: TokenIssuer,
  ) {}

  @Post('request')
  @HttpCode(202)
  public async request(@Body() dto?: RequestOtpDto): Promise<{ success: boolean }> {
    await this.requestUseCase.execute({ dto });
    return { success: true };
  }

  @Post('verify')
  @HttpCode(200)
  public async verify(@Body() dto?: VerifyOtpDto): Promise<any> {
    const result: any = await this.verifyUseCase.execute({ dto });
    if (result.kind !== 'valid') {
      throw new BadRequestException();
    }
    const subject = (dto as any)?.subject ?? (dto as any)?.email ?? (dto as any)?.destination ?? '';
    const user: any = await (this.users as any).findByEmail?.(String(subject).trim().toLowerCase());
    if (!user) {
      throw new BadRequestException();
    }
    const session = Math.random().toString(36).slice(2);
    const tokenId = Math.random().toString(36).slice(2);
    const payload = {
      sub: user?.sub?.toString?.() ?? String(user.id),
      userId: user.id,
      email: user.email,
      roles: Array.isArray(user.roles) ? user.roles : [],
      jti: tokenId,
      sid: session,
    };
    const accessToken = await this.issuer.issueAccessToken(payload as any);
    const refreshToken = await this.issuer.issueRefreshToken(payload as any);
    const tokens = buildIssuedTokens(accessToken, refreshToken);
    return { accessToken, refreshToken, tokens };
  }
}