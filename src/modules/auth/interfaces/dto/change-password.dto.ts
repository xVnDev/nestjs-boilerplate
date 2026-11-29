/**
 * @file Change password DTO.
 */

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MinLength } from 'class-validator';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';

export class ChangePasswordDto {
  private static readonly faker = createSeededFaker(41);

  @ApiProperty({
    example: ChangePasswordDto.faker.internet.password({ length: 12 }),
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  currentPassword!: string;

  @ApiProperty({
    example: ChangePasswordDto.faker.internet.password({ length: 12 }),
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(8)
  newPassword!: string;
}
