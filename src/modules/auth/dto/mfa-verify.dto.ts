import { i18nIssueMessage } from '@nestjs/i18n';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';

const mfaVerifySchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, validationMessages.tooShort)
      .max(32, validationMessages.tooLong)
      .optional(),
    recoveryCode: z
      .string()
      .trim()
      .min(1, validationMessages.tooShort)
      .max(64, validationMessages.tooLong)
      .optional(),
  })
  .strict()
  .refine((v) => Boolean(v.code) !== Boolean(v.recoveryCode), {
    message: i18nIssueMessage('validation.mfa.codeOrRecovery'),
  })
  .meta({ id: 'MfaVerify' });

export class MfaVerifyDto extends createZodDto(mfaVerifySchema) {}
