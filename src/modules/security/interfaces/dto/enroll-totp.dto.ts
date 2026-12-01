import { IsOptional, IsString } from 'class-validator';

export class EnrollTotpDto {
  @IsOptional()
  @IsString()
  userId?: string;
}
