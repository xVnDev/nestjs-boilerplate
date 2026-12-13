import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email(validationMessages.invalidEmail)
      .max(320, validationMessages.tooLong),
  );

const magicLinkRequestSchema = z.object({
  email: emailSchema,
  redirectTo: z.string().optional(),
  handoff: z
    .object({
      redirectUri: z.url(validationMessages.invalidUrl),
      codeChallenge: z.string().min(1, validationMessages.tooShort),
      state: z.string().optional(),
    })
    .optional(),
});

/** What `POST /auth/magic-link` accepts. */
export class MagicLinkRequestDto extends createZodDto(magicLinkRequestSchema) {}

const magicLinkConsumeSchema = z.object({
  token: z.string().min(1, validationMessages.tooShort),
});

/** What `POST /auth/magic-link/consume` accepts. */
export class MagicLinkConsumeDto extends createZodDto(magicLinkConsumeSchema) {}

const magicLinkCodeSchema = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .min(1, validationMessages.tooShort)
    .max(32, validationMessages.tooLong),
});

/** What `POST /auth/magic-link/code` and `POST /auth/token/code` accept. */
export class MagicLinkCodeDto extends createZodDto(magicLinkCodeSchema) {}

const magicLinkHandOffSchema = z.object({
  token: z.string().min(1, validationMessages.tooShort),
  redirectUri: z.url(validationMessages.invalidUrl),
  codeChallenge: z.string().min(1, validationMessages.tooShort),
  state: z.string().optional(),
});

/** What `POST /auth/magic-link/hand-off` accepts. */
export class MagicLinkHandOffDto extends createZodDto(magicLinkHandOffSchema) {}

const handoffExchangeSchema = z.object({
  code: z.string().min(1, validationMessages.tooShort),
  codeVerifier: z.string().min(1, validationMessages.tooShort),
  secondFactor: z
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
    .optional(),
});

/** What `POST /auth/token/handoff` accepts. */
export class HandoffExchangeDto extends createZodDto(handoffExchangeSchema) {}
