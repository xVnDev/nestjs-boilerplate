import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { passwordSchema } from './auth-fields.js';
import { openApiExamples } from '../../../common/openapi/examples.js';

const passwordResetSchema = z.object({
  token: z.string().min(1).max(512).meta({
    description: 'The token from the password reset link in the email.',
    example: openApiExamples.token,
  }),
  password: passwordSchema,
});

/** What `POST /auth/password/reset` accepts. */
export class PasswordResetDto extends createZodDto(passwordResetSchema) {}
