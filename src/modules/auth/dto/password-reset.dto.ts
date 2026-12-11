import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { passwordSchema } from './auth-fields.js';

const passwordResetSchema = z.object({
  token: z.string().min(1).max(512),
  password: passwordSchema,
});

/** What `POST /auth/password/reset` accepts. */
export class PasswordResetDto extends createZodDto(passwordResetSchema) {}
