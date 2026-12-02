/**
 * @file Login controller.
 */

import {
  Body,
  Controller,
  HttpCode,
  Post,
  Res,
  UseGuards,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { LoginUseCase } from '../../use-cases/login.use-case.js';
import { AccountRateLimitGuard } from '../../../security/interfaces/guards/account-rate-limit.guard.js';
import { LoginDto } from '../dto/login.dto.js';

@ApiTags('auth')
@Controller('auth')
@UseGuards(AccountRateLimitGuard)
export class AuthLoginController {
  public constructor(private readonly loginUseCase: LoginUseCase) {}

  @Post('login')
  @HttpCode(200)
  public async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<any> {
    const result: any = await this.loginUseCase.execute(dto);
    const kind = result?.kind ?? result?.status ?? result?.type;
    if (kind === 'invalidCredentials') {
      throw new UnauthorizedException();
    }
    if (kind === 'locked') {
      throw new UnauthorizedException('account temporarily locked');
    }
    if (kind === 'mfaChallenge' || kind === 'challenge') {
      return {
        challengeToken:
          result?.challengeToken ?? result?.challenge ?? result?.mfaToken,
        mfaRequired: true,
      };
    }
    if (kind === 'unverified') {
      /* v8 ignore next */
      res.status(202);
    }
    return {
      accessToken: result?.accessToken ?? result?.tokens?.accessToken,
      refreshToken: result?.refreshToken ?? result?.tokens?.refreshToken,
      expiresIn: result?.expiresIn ?? result?.tokens?.expiresIn,
      kid: result?.kid ?? result?.tokens?.kid,
    };
  }
}
