/**
 * @file Reset password controller.
 */

import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ResetPasswordUseCase } from '../../use-cases/reset-password.use-case.js';
import { ResetPasswordDto } from '../dto/reset-password.dto.js';

@ApiTags('auth')
@Controller('auth')
export class ResetPasswordController {
  public constructor(private readonly useCase: ResetPasswordUseCase) {}

  @Post('reset-password')
  @HttpCode(200)
  public async resetPassword(
    @Body() dto: ResetPasswordDto,
  ): Promise<{ success: boolean }> {
    const result: any = await this.useCase.execute(dto);
    const kind = result?.kind ?? result?.status ?? result?.type;
    if (kind === 'invalidOrExpiredToken') {
      throw new BadRequestException();
    }
    return { success: true };
  }
}
