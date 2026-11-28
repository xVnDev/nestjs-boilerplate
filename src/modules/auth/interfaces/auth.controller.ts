/**
 * @file Auth controller.
 */

import {
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Optional } from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { LocalAuthGuard } from './guards/local-auth.guard.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { LoginUseCase } from '../use-cases/login.use-case.js';
import { RotateRefreshTokenUseCase } from '../use-cases/rotate-refresh-token.use-case.js';
import { RevokeTokensUseCase } from '../use-cases/revoke-tokens.use-case.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
import { LogoutDto } from './dto/logout.dto.js';
import { toAuthResponse } from './mappers/auth-response.mapper.js';
import { RevocationCommand } from '../domain/value-objects/revocation-command.vo.js';
import type { AuthenticatedPrincipal } from '../domain/types/auth.types.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  public constructor(
    private readonly loginUseCase: LoginUseCase,
    @Optional()
    @Inject(RotateRefreshTokenUseCase)
    private readonly rotateRefreshTokenUseCase?: RotateRefreshTokenUseCase,
    @Optional()
    @Inject(RevokeTokensUseCase)
    private readonly revokeTokensUseCase?: RevokeTokensUseCase,
  ) {}

  @Post('login')
  @HttpCode(200)
  @UseGuards(LocalAuthGuard)
  public async login(
    @Req() req: { user: AuthenticatedPrincipal },
    @Body() _dto: LoginDto,
  ) {
    const result = await this.loginUseCase.execute(req.user);
    return toAuthResponse(result);
  }

  @Post('refresh')
  @HttpCode(200)
  public async refresh(@Body() dto: RefreshDto) {
    if (!this.rotateRefreshTokenUseCase) {
      throw new UnauthorizedException();
    }
    const result = await this.rotateRefreshTokenUseCase.execute(
      dto.refreshToken,
    );
    return {
      accessToken: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      expiresIn: result.tokens.expiresIn,
      kid: result.tokens.kid,
    };
  }

  @Post('logout')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  public async logout(@Req() req: any, @Body() _dto: LogoutDto) {
    const header = req.headers?.authorization ?? '';
    const accessToken = header.startsWith('Bearer ')
      ? header.slice(7)
      : '';
    const sessionId = req.user?.sessionId;

    if (this.revokeTokensUseCase && sessionId) {
      await this.revokeTokensUseCase.execute(
        new RevocationCommand({
          scope: 'session',
          sessionId,
        }),
        accessToken,
      );
    }

    return { success: true };
  }
}
