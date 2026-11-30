/**
 * @file Unlock controller.
 */

import {
  Body,
  Controller,
  HttpCode,
  Post,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SelfUnlockUseCase } from '../../use-cases/self-unlock.use-case.js';
import { UnlockDto } from '../dto/unlock.dto.js';

@ApiTags('auth')
@Controller('auth')
export class UnlockController {
  public constructor(private readonly useCase: SelfUnlockUseCase) {}

  @Post('unlock')
  @HttpCode(200)
  public async unlock(@Body() dto: UnlockDto): Promise<{ success: boolean }> {
    if (!dto?.token) {
      throw new UnauthorizedException();
    }
    const result: any = await this.useCase.execute(dto);
    const kind = result?.kind ?? result?.status ?? result?.type;
    if (kind === 'invalidOrExpiredToken') {
      throw new BadRequestException();
    }
    return { success: true };
  }
}
