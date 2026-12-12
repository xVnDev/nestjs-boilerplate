import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const emailSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(320),
});

export class UpdateEmailDto extends createZodDto(emailSchema) {}
