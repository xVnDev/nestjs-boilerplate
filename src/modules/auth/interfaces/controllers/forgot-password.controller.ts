/**
 * @file Forgot password controller.
 */

import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ForgotPasswordUseCase } from '../../use-cases/forgot-password.use-case.js';
import { ForgotPasswordDto } from '../dto/forgot-password.dto.js';

@ApiTags('auth')
@Controller('auth')
export class ForgotPasswordController {
  public constructor(private readonly useCase: ForgotPasswordUseCase) {}

  @Post('forgot-password')
  @HttpCode(202)
  public async forgotPassword(
    @Body() dto: ForgotPasswordDto,
  ): Promise<{ message: string }> {
    await this.useCase.execute(dto);
    return { message: 'If the account exists, a reset link has been sent' };
  }
}
