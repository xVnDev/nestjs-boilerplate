import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';

/** What `PublicKeyCredential.toJSON()` returns after `credentials.create()`. */
const registrationResponseSchema = z.object({
  id: z.string().min(1, validationMessages.tooShort),
  rawId: z.string().min(1, validationMessages.tooShort),
  type: z.literal('public-key', validationMessages.invalidValue),
  response: z.object({
    clientDataJSON: z.string().min(1, validationMessages.tooShort),
    attestationObject: z.string().min(1, validationMessages.tooShort),
    transports: z.array(z.string()).optional(),
  }),
});

/** What `PublicKeyCredential.toJSON()` returns after `credentials.get()`. */
const authenticationResponseSchema = z.object({
  id: z.string().min(1, validationMessages.tooShort),
  rawId: z.string().min(1, validationMessages.tooShort),
  type: z.literal('public-key', validationMessages.invalidValue),
  response: z.object({
    clientDataJSON: z.string().min(1, validationMessages.tooShort),
    authenticatorData: z.string().min(1, validationMessages.tooShort),
    signature: z.string().min(1, validationMessages.tooShort),
    userHandle: z.string().nullable().optional(),
  }),
});

export class PasskeyRegistrationDto extends createZodDto(
  registrationResponseSchema,
) {}

export class PasskeyAuthenticationDto extends createZodDto(
  authenticationResponseSchema,
) {}
