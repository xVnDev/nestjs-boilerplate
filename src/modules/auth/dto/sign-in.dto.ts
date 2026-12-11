import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { emailSchema, passwordSchema } from './auth-fields.js';

const signInSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

/** What `POST /auth/sign-in` and `POST /auth/token` accept. */
export class SignInDto extends createZodDto(signInSchema) {}
