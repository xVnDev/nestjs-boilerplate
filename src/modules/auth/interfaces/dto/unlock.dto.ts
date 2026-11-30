/**
 * @file Unlock DTO.
 */

import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';

export class UnlockDto {
  private static readonly faker = createSeededFaker(41);

  @ApiProperty({ example: UnlockDto.faker.string.uuid() })
  @IsOptional()
  @IsString()
  token?: string;
}
