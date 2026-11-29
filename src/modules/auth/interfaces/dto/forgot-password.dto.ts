/**
 * @file Forgot password DTO.
 */

import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString } from 'class-validator';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';

export class ForgotPasswordDto {
  private static readonly faker = createSeededFaker(33);

  @ApiProperty({ example: ForgotPasswordDto.faker.internet.email() })
  @IsString()
  @IsEmail()
  email!: string;
}
