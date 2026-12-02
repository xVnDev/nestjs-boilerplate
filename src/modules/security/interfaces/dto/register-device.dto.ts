/**
 * @file Register device DTO.
 */

import { IsOptional, IsString, MaxLength } from 'class-validator';

/** Thin DTO for self-service device registration. */
export class RegisterDeviceDto {
  /** Raw user-agent; hashed, never persisted. Falls back to request header. */
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  userAgent?: string;

  /** Raw client IP; hashed, never persisted. Falls back to request IP. */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  ip?: string;

  /** Caller-supplied stable device id; generated when omitted. */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  deviceId?: string;
}
