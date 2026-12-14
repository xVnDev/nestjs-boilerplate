import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  openApiExamples,
  openApiResponseExamples,
} from '../openapi/examples.js';

/** One refused field inside an error response. */
export const apiErrorDetailSchema = z
  .object({
    field: z.string().meta({
      description: 'The request field the error is about.',
      example: 'email',
    }),
    code: z.string().meta({
      description:
        'The i18n key of the message, such as `validation.email.invalid`.',
      example: 'validation.email.invalid',
    }),
    params: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .optional()
      .meta({
        description: 'The values the message interpolates.',
        example: { min: 12 },
      }),
  })
  .meta({ id: 'ApiErrorDetail' });

const apiErrorSchema = z
  .object({
    statusCode: z.number().int().min(400).max(599).meta({
      description: 'The HTTP status the response carries.',
      example: 401,
    }),
    errorCode: z.string().meta({
      description:
        'A stable machine-readable code, such as `invalid_credentials`. Clients match on this, not on the message.',
      example: 'invalid_credentials',
    }),
    message: z.string().meta({
      description:
        'A human-readable message, translated to the locale of the request.',
      example: 'Invalid email or password',
    }),
    details: z.array(apiErrorDetailSchema).optional().meta({
      description:
        'One entry per refused field. Absent when the error is not about a field.',
      example: openApiResponseExamples.validationError.details,
    }),
    requestId: z.string().meta({
      description:
        'The request id the response returned, so a client can quote it in a report.',
      example: openApiExamples.requestId,
    }),
  })
  .meta({
    id: 'ApiError',
    description:
      'The envelope every error response follows: a status, a stable code, a translated message, optional field details and the request id.',
    example: openApiResponseExamples.validationError,
  });

/** The error body every route answers, documented once. */
export class ApiErrorDto extends createZodDto(apiErrorSchema) {}
