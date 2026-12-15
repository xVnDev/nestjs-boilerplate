import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { emailSchema, passwordSchema } from './auth-fields.js';

const signUpSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
  })
  .strict()
  .meta({ id: 'SignUp' });

/** What `POST /auth/sign-up` accepts. */
export class SignUpDto extends createZodDto(signUpSchema) {}
