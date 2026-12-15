import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';

const emailSchema = z
  .object({
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email(validationMessages.invalidEmail)
      .max(320, validationMessages.tooLong),
    currentPassword: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(128, validationMessages.tooLong)
      .meta({
        description:
          'The password the account signs in with today. A wrong one answers 401.',
        example: openApiExamples.password,
      }),
  })
  .strict()
  .meta({ id: 'UpdateEmail' });

/** What `PATCH /me/email` accepts. */
export class UpdateEmailDto extends createZodDto(emailSchema) {}
