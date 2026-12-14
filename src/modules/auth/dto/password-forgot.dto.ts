import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { emailSchema } from './auth-fields.js';

const passwordForgotSchema = z
  .object({
    email: emailSchema,
  })
  .strict()
  .meta({ id: 'PasswordForgot' });

/** What `POST /auth/password/forgot` accepts. */
export class PasswordForgotDto extends createZodDto(passwordForgotSchema) {}
