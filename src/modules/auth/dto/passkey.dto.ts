import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/** What `PublicKeyCredential.toJSON()` returns after `credentials.create()`. */
const registrationResponseSchema = z.object({
  id: z.string().min(1),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  response: z.object({
    clientDataJSON: z.string().min(1),
    attestationObject: z.string().min(1),
    transports: z.array(z.string()).optional(),
  }),
});

/** What `PublicKeyCredential.toJSON()` returns after `credentials.get()`. */
const authenticationResponseSchema = z.object({
  id: z.string().min(1),
  rawId: z.string().min(1),
  type: z.literal('public-key'),
  response: z.object({
    clientDataJSON: z.string().min(1),
    authenticatorData: z.string().min(1),
    signature: z.string().min(1),
    userHandle: z.string().nullable().optional(),
  }),
});

export class PasskeyRegistrationDto extends createZodDto(
  registrationResponseSchema,
) {}

export class PasskeyAuthenticationDto extends createZodDto(
  authenticationResponseSchema,
) {}
