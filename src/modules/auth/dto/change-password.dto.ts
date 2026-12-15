import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';
import { passwordSchema } from './auth-fields.js';

const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(128, validationMessages.tooLong)
      .meta({
        description:
          'The password the account signs in with today. A wrong one answers 401.',
        example: openApiExamples.password,
      }),
    newPassword: passwordSchema,
  })
  .strict()
  .meta({ id: 'ChangePassword' });

/** What `POST /auth/password/change` accepts. */
export class ChangePasswordDto extends createZodDto(changePasswordSchema) {}
