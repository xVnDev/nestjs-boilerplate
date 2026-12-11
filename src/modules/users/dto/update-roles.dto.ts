import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { openApiExamples } from '../../../common/openapi/examples.js';

const updateRolesSchema = z.object({
  roles: z
    .array(z.enum(['customer', 'staff', 'admin']))
    .min(1)
    .meta({
      description:
        'The roles to give the account. It replaces the roles it held before.',
      example: openApiExamples.roles,
    }),
});

/** What `PATCH /users/:id/roles` accepts: at least one role. */
export class UpdateRolesDto extends createZodDto(updateRolesSchema) {}
