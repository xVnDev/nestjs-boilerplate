import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';

/**
 * The word a client types to confirm its account is deleted. Deletion cannot
 * be undone, so a body alone must not be enough: a client that sends the
 * password by mistake still has to name the intent.
 */
export const deleteAccountConfirmation = 'DELETE';

const deleteAccountSchema = z
  .object({
    password: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(128, validationMessages.tooLong)
      .meta({
        description:
          'The password the account signs in with today. A wrong one answers 401.',
        example: openApiExamples.password,
      }),
    confirmation: z
      .string()
      .min(1, validationMessages.tooShort)
      .refine(
        (value) => value === deleteAccountConfirmation,
        validationMessages.invalidValue,
      )
      .meta({
        description: `Type \`${deleteAccountConfirmation}\` to confirm that the account and its data are removed.`,
        example: deleteAccountConfirmation,
      }),
  })
  .strict()
  .meta({ id: 'DeleteAccount' });

/** What `DELETE /me` accepts: the password and an explicit confirmation. */
export class DeleteAccountDto extends createZodDto(deleteAccountSchema) {}
