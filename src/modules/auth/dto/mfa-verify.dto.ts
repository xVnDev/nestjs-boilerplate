import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const mfaVerifySchema = z
  .object({
    code: z.string().trim().min(1).max(32).optional(),
    recoveryCode: z.string().trim().min(1).max(64).optional(),
  })
  .refine((v) => Boolean(v.code) !== Boolean(v.recoveryCode), {
    message: 'Provide either code or recoveryCode',
  });

export class MfaVerifyDto extends createZodDto(mfaVerifySchema) {}
