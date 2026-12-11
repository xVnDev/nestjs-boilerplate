import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { openApiExamples } from '../../../common/openapi/examples.js';

const emailVerificationSchema = z.object({
  token: z.string().min(1).max(512).meta({
    description: 'The token from the verification link in the email.',
    example: openApiExamples.token,
  }),
});

/** What `POST /auth/email/verify` accepts. */
export class EmailVerificationDto extends createZodDto(
  emailVerificationSchema,
) {}
