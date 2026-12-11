import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { openApiExamples } from '../../../common/openapi/examples.js';

const revokeTokenSchema = z.object({
  refreshToken: z.string().min(1).max(512).meta({
    description: 'The refresh token to revoke.',
    example: openApiExamples.refreshToken,
  }),
});

/** What `POST /auth/token/revoke` accepts. */
export class RevokeTokenDto extends createZodDto(revokeTokenSchema) {}
