import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const revokeTokenSchema = z.object({
  refreshToken: z.string().min(1).max(512),
});

/** What `POST /auth/token/revoke` accepts. */
export class RevokeTokenDto extends createZodDto(revokeTokenSchema) {}
