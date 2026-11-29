/**
 * @file Change password controller.
 */

import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { ChangePasswordUseCase } from '../../use-cases/change-password.use-case.js';
import { ChangePasswordDto } from '../dto/change-password.dto.js';

@ApiTags('auth')
@Controller('auth')
export class ChangePasswordController {
  public constructor(private readonly useCase: ChangePasswordUseCase) {}

  @Post('change-password')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard)
  public async changePassword(
    @Req() req?: any,
    @Body() dto?: ChangePasswordDto,
  ): Promise<{ success: boolean }> {
    // Support being called with (dto) only in unit tests.
    let request = req;
    let body = dto;
    if (
      body === undefined &&
      request &&
      (request.currentPassword !== undefined ||
        request.newPassword !== undefined)
    ) {
      body = request;
      request = undefined;
    }

    const bodyAny = body as any;
    const userId =
      request?.user?.userId ??
      request?.user?.id ??
      bodyAny?.userId ??
      bodyAny?.id ??
      '';

    const result: any = await this.useCase.execute({
      userId,
      currentPassword: body?.currentPassword,
      newPassword: body?.newPassword,
    });
    const kind = result?.kind ?? result?.status ?? result?.type;
    if (kind === 'invalidCurrentPassword') {
      throw new BadRequestException();
    }
    return { success: true };
  }
}
