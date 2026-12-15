import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';
import { maxTokenLength } from './auth-fields.js';

const refreshTokenSchema = z
  .object({
    refreshToken: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(maxTokenLength, validationMessages.tooLong)
      .meta({
        description:
          'The refresh token from a previous `POST /auth/token` or refresh response.',
        example: openApiExamples.refreshToken,
      }),
  })
  .strict()
  .meta({ id: 'RefreshToken' });

/** What `POST /auth/token/refresh` accepts. */
export class RefreshTokenDto extends createZodDto(refreshTokenSchema) {}
