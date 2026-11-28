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
import { LoginUseCase } from '../use-cases/login.use-case.js';
import { RotateRefreshTokenUseCase } from '../use-cases/rotate-refresh-token.use-case.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
import { toAuthResponse } from './mappers/auth-response.mapper.js';
import type { AuthenticatedPrincipal } from '../domain/types/auth.types.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  public constructor(
    private readonly loginUseCase: LoginUseCase,
    @Optional()
    @Inject(RotateRefreshTokenUseCase)
    private readonly rotateRefreshTokenUseCase?: RotateRefreshTokenUseCase,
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
}
