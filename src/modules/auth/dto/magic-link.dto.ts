import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import {
  maxCodeChallengeLength,
  maxRedirectLength,
  maxStateLength,
  maxTokenLength,
} from './auth-fields.js';

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    z
      .email(validationMessages.invalidEmail)
      .max(320, validationMessages.tooLong),
  );

const redirectUriSchema = z
  .url(validationMessages.invalidUrl)
  .max(maxRedirectLength, validationMessages.tooLong);

const codeChallengeSchema = z
  .string()
  .min(1, validationMessages.tooShort)
  .max(maxCodeChallengeLength, validationMessages.tooLong);

const stateSchema = z
  .string()
  .max(maxStateLength, validationMessages.tooLong)
  .optional();

const magicLinkRequestSchema = z
  .object({
    email: emailSchema,
    redirectTo: z
      .string()
      .max(maxRedirectLength, validationMessages.tooLong)
      .optional(),
    handoff: z
      .object({
        redirectUri: redirectUriSchema,
        codeChallenge: codeChallengeSchema,
        state: stateSchema,
      })
      .strict()
      .optional(),
  })
  .strict()
  .meta({ id: 'MagicLinkRequest' });

/** What `POST /auth/magic-link` accepts. */
export class MagicLinkRequestDto extends createZodDto(magicLinkRequestSchema) {}

const magicLinkConsumeSchema = z
  .object({
    token: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(maxTokenLength, validationMessages.tooLong),
  })
  .strict()
  .meta({ id: 'MagicLinkConsume' });

/** What `POST /auth/magic-link/consume` accepts. */
export class MagicLinkConsumeDto extends createZodDto(magicLinkConsumeSchema) {}

const magicLinkCodeSchema = z
  .object({
    email: emailSchema,
    code: z
      .string()
      .trim()
      .min(1, validationMessages.tooShort)
      .max(32, validationMessages.tooLong),
  })
  .strict()
  .meta({ id: 'MagicLinkCode' });

/** What `POST /auth/magic-link/code` and `POST /auth/token/code` accept. */
export class MagicLinkCodeDto extends createZodDto(magicLinkCodeSchema) {}

const magicLinkHandOffSchema = z
  .object({
    token: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(maxTokenLength, validationMessages.tooLong),
    redirectUri: redirectUriSchema,
    codeChallenge: codeChallengeSchema,
    state: stateSchema,
  })
  .strict()
  .meta({ id: 'MagicLinkHandOff' });

/** What `POST /auth/magic-link/hand-off` accepts. */
export class MagicLinkHandOffDto extends createZodDto(magicLinkHandOffSchema) {}

const handoffExchangeSchema = z
  .object({
    code: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(maxTokenLength, validationMessages.tooLong),
    codeVerifier: z
      .string()
      .min(1, validationMessages.tooShort)
      .max(maxCodeChallengeLength, validationMessages.tooLong),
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
      .strict()
      .optional(),
  })
  .strict()
  .meta({ id: 'HandoffExchange' });

/** What `POST /auth/token/handoff` accepts. */
export class HandoffExchangeDto extends createZodDto(handoffExchangeSchema) {}
