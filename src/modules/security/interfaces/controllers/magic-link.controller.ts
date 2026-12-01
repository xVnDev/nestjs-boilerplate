import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequestMagicLinkUseCase } from '../../application/use-cases/request-magic-link.use-case.js';
import { VerifyMagicLinkUseCase } from '../../application/use-cases/verify-magic-link.use-case.js';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import { USER_REPOSITORY } from '../../../shared/ports/tokens.js';
import type { TokenIssuer } from '../../../shared/ports/token-issuer.port.js';
import { TOKEN_ISSUER } from '../../../shared/ports/tokens.js';
import { issueChallengeTokens } from '../../application/use-cases/issue-challenge-tokens.js';

@ApiTags('auth')
@Controller('auth/magic-link')
export class MagicLinkController {
  public constructor(
    private readonly requestUseCase: RequestMagicLinkUseCase,
    private readonly verifyUseCase: VerifyMagicLinkUseCase,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TOKEN_ISSUER) private readonly issuer: TokenIssuer,
  ) {}

  @Post('request')
  @HttpCode(202)
  public async request(@Body() dto?: any): Promise<{ success: boolean }> {
    await this.requestUseCase.execute({ dto });
    return { success: true };
  }

  @Get('verify')
  public async verify(@Query('token') token?: string): Promise<any> {
    const result: any = await this.verifyUseCase.execute({ token });
    if (result.kind !== 'valid') {
      throw new BadRequestException();
    }
    const subject = result.subject;
    const user: any = await (this.users as any).findByEmail?.(
      String(subject).trim().toLowerCase(),
    );
    if (!user) {
      throw new BadRequestException();
    }
    const { accessToken, refreshToken, tokens } = await issueChallengeTokens(
      this.users,
      this.issuer,
      user.id,
    );
    return { accessToken, refreshToken, tokens };
  }
}
