import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { emailSchema, passwordSchema } from './auth-fields.js';

const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  code: z.string().trim().min(1).max(32).optional(),
  recoveryCode: z.string().trim().min(1).max(64).optional(),
});

/** What `POST /auth/sign-in` and `POST /auth/token` accept. */
export class SignInDto extends createZodDto(signInSchema) {}
