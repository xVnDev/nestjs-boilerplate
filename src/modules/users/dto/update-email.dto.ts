import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { openApiExamples } from '../../../common/openapi/examples.js';

const emailSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
  currentPassword: z.string().min(1).max(128).meta({
    description:
      'The password the account signs in with today. A wrong one answers 401.',
    example: openApiExamples.password,
  }),
});

/** What `PATCH /me/email` accepts. */
export class UpdateEmailDto extends createZodDto(emailSchema) {}
