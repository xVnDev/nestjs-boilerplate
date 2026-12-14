import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';

const mfaCodeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, validationMessages.tooShort)
      .max(32, validationMessages.tooLong),
  })
  .strict();

export class MfaCodeDto extends createZodDto(mfaCodeSchema) {}
