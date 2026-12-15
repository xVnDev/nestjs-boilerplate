import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { openApiExamples } from '../../../common/openapi/examples.js';

/** One of the roles a user can hold. */
export const roleSchema = z.enum(['customer', 'staff', 'admin']).meta({
  id: 'Role',
  description:
    'A role that decides what the account may do. `customer` is the default, `staff` and `admin` unlock the staff pages.',
  example: openApiExamples.role,
});

/** An account as the API returns it. The password hash never travels. */
export const userSchema = z
  .object({
    id: z.uuid().meta({
      description: 'The unique identifier of the account.',
      example: openApiExamples.userId,
    }),
    email: z.email().meta({
      description: 'The account email address, stored trimmed and lowercased.',
      example: openApiExamples.email,
    }),
    emailVerified: z.boolean().meta({
      description: 'Whether the account proved this email address.',
      example: false,
    }),
    roles: z.array(roleSchema).meta({
      description: 'The roles that decide what the account may do.',
      example: openApiExamples.roles,
    }),
    createdAt: z.iso.datetime().meta({
      description: 'When the account was created, as an ISO 8601 timestamp.',
      example: openApiExamples.createdAt,
    }),
    updatedAt: z.iso.datetime().meta({
      description: 'When the account last changed, as an ISO 8601 timestamp.',
      example: openApiExamples.updatedAt,
    }),
  })
  .meta({
    id: 'User',
    description: 'An account as the API returns it.',
  });

/** An account, as the routes about one account answer. */
export class UserDto extends createZodDto(userSchema) {}

const usersResponseSchema = z
  .object({
    users: z.array(userSchema).meta({
      description: 'One page of accounts, oldest first.',
    }),
    nextCursor: z.string().nullable().meta({
      description:
        'Where the next page starts, or `null` on the last page. Send it back as `?cursor=`.',
    }),
  })
  .meta({ id: 'UsersResponse' });

/** The staff listing of accounts. */
export class UsersResponseDto extends createZodDto(usersResponseSchema) {}
