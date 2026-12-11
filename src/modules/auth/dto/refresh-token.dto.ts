import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1).max(512),
});

/** What `POST /auth/token/refresh` accepts. */
export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}
