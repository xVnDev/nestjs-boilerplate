import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';

/** The most accounts one page of the staff listing may carry. */
export const maxUserPageSize = 100;

/** How many accounts a page carries when the request names no size. */
export const defaultUserPageSize = 20;

/** The longest cursor a client may send back. */
export const maxUserCursorLength = 512;

const listUsersQuerySchema = z
  .object({
    limit: z.coerce
      .number()
      .int(validationMessages.invalidValue)
      .min(1)
      .max(maxUserPageSize)
      .default(defaultUserPageSize)
      .meta({
        description: `How many accounts one page carries, from 1 to ${maxUserPageSize}. Defaults to ${defaultUserPageSize}.`,
        example: defaultUserPageSize,
      }),
    cursor: z
      .string()
      .max(maxUserCursorLength, validationMessages.tooLong)
      .optional()
      .meta({
        description:
          'The `nextCursor` of the page before. Omit it for the first page.',
      }),
  })
  .strict()
  .meta({ id: 'ListUsersQuery' });

/** What `GET /users` reads from the query string. */
export class ListUsersQueryDto extends createZodDto(listUsersQuerySchema) {}
