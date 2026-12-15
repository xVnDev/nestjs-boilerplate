import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';
import { maxTokenLength } from './auth-fields.js';

const revokeTokenSchema = z
  .object({
    refreshToken: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(maxTokenLength, validationMessages.tooLong)
      .meta({
        description: 'The refresh token to revoke.',
        example: openApiExamples.refreshToken,
      }),
  })
  .strict()
  .meta({ id: 'RevokeToken' });

/** What `POST /auth/token/revoke` accepts. */
export class RevokeTokenDto extends createZodDto(revokeTokenSchema) {}
