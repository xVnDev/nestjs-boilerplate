import { IsOptional, IsString } from 'class-validator';

export class RequestMagicLinkDto {
  @IsOptional()
  @IsString()
  subject?: string;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  destination?: string;

  @IsOptional()
  @IsString()
  purpose?: string;
}
