/**
 * @file Registration controller.
 */

import {
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RegisterUserUseCase } from '../../use-cases/register-user.use-case.js';
import { RegisterUserDto } from '../dto/register-user.dto.js';

@ApiTags('auth')
@Controller('auth')
export class AuthRegisterController {
  public constructor(private readonly registerUser: RegisterUserUseCase) {}

  @Post('register')
  @HttpCode(201)
  public async register(
    @Body() dto: RegisterUserDto,
  ): Promise<{ id?: string }> {
    const result: any = await this.registerUser.execute(dto);
    const kind = result?.kind ?? result?.status ?? result?.type;
    if (kind === 'duplicateEmail') {
      throw new ConflictException();
    }
    const user = result?.user;
    return user ? { id: user.id } : {};
  }
}
