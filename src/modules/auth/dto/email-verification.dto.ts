import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const emailVerificationSchema = z.object({
  token: z.string().min(1).max(512),
});

/** What `POST /auth/email/verify` accepts. */
export class EmailVerificationDto extends createZodDto(
  emailVerificationSchema,
) {}
