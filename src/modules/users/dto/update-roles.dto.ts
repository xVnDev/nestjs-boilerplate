import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';

/** The roles a user can hold: a list longer than this names a duplicate. */
const maxRoles = 3;

const updateRolesSchema = z
  .object({
    roles: z
      .array(
        z.enum(['customer', 'staff', 'admin'], validationMessages.invalidValue),
      )
      .min(1, validationMessages.tooFew)
      .max(maxRoles, validationMessages.tooMany)
      .meta({
        description:
          'The roles to give the account. It replaces the roles it held before.',
        example: openApiExamples.roles,
      }),
  })
  .strict()
  .meta({ id: 'UpdateRoles' });

/** What `PATCH /users/:id/roles` accepts: at least one role. */
export class UpdateRolesDto extends createZodDto(updateRolesSchema) {}
