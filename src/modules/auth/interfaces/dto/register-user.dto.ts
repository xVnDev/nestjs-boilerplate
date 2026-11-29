/**
 * @file Registration DTO.
 */

import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';

export class RegisterUserDto {
  private static readonly faker = createSeededFaker(27);

  @ApiProperty({ example: RegisterUserDto.faker.internet.email() })
  @IsEmail()
  email!: string;

  @ApiProperty({
    example: RegisterUserDto.faker.internet.password({ length: 12 }),
  })
  @IsString()
  @MinLength(8)
  password!: string;
}
