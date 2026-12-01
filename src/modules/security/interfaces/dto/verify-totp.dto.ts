import { IsOptional, IsString } from 'class-validator';

export class VerifyTotpDto {
  @IsOptional()
  @IsString()
  challenge?: string;

  @IsOptional()
  @IsString()
  challengeToken?: string;

  @IsOptional()
  @IsString()
  mfaToken?: string;

  @IsOptional()
  @IsString()
  token?: string;

  @IsOptional()
  @IsString()
  code?: string;
}
