/**
 * @file Reset password DTO.
 */

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';

export class ResetPasswordDto {
  private static readonly faker = createSeededFaker(37);

  @ApiProperty({ example: ResetPasswordDto.faker.string.uuid() })
  @IsString()
  @IsNotEmpty()
  token!: string;

  @ApiProperty({
    example: ResetPasswordDto.faker.internet.password({ length: 12 }),
  })
  @IsString()
  @MinLength(8)
  newPassword!: string;
}
