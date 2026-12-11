import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const mfaCodeSchema = z.object({
  code: z.string().trim().min(1).max(32),
});

export class MfaCodeDto extends createZodDto(mfaCodeSchema) {}
