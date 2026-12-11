import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const updateRolesSchema = z.object({
  roles: z.array(z.enum(['customer', 'staff', 'admin'])).min(1),
});

/** What `PATCH /users/:id/roles` accepts: at least one role. */
export class UpdateRolesDto extends createZodDto(updateRolesSchema) {}
