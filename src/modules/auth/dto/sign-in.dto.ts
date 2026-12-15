import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { emailSchema, passwordSchema } from './auth-fields.js';

const signInSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    code: z
      .string()
      .trim()
      .min(1, validationMessages.tooShort)
      .max(32, validationMessages.tooLong)
      .optional(),
    recoveryCode: z
      .string()
      .trim()
      .min(1, validationMessages.tooShort)
      .max(64, validationMessages.tooLong)
      .optional(),
  })
  .strict()
  .meta({ id: 'SignIn' });

/** What `POST /auth/sign-in` and `POST /auth/token` accept. */
export class SignInDto extends createZodDto(signInSchema) {}
