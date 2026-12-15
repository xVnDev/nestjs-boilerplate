import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';
import { maxTokenLength, passwordSchema } from './auth-fields.js';

const passwordResetSchema = z
  .object({
    token: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(maxTokenLength, validationMessages.tooLong)
      .meta({
        description: 'The token from the password reset link in the email.',
        example: openApiExamples.token,
      }),
    password: passwordSchema,
  })
  .strict()
  .meta({ id: 'PasswordReset' });

/** What `POST /auth/password/reset` accepts. */
export class PasswordResetDto extends createZodDto(passwordResetSchema) {}
