import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';

/** Longest credential id or user handle, base64url, that a browser may send. */
const maxCredentialIdLength = 1024;

/** Longest `clientDataJSON`, which carries the challenge and origin. */
const maxClientDataLength = 2048;

/** Longest attestation object, which may include a certificate chain. */
const maxAttestationLength = 65_536;

/** Longest authenticator data and signature of an assertion. */
const maxAuthenticatorDataLength = 2048;
const maxSignatureLength = 4096;

/** Longest transport hint, and how many a browser may name. */
const maxTransportLength = 32;
const maxTransports = 10;

const credentialIdSchema = z
  .string()
  .min(1, validationMessages.tooShort)
  .max(maxCredentialIdLength, validationMessages.tooLong);

const credentialTypeSchema = z.literal(
  'public-key',
  validationMessages.invalidValue,
);

/** What `PublicKeyCredential.toJSON()` returns after `credentials.create()`. */
const registrationResponseSchema = z
  .object({
    id: credentialIdSchema,
    rawId: credentialIdSchema,
    type: credentialTypeSchema,
    response: z
      .object({
        clientDataJSON: z
          .string()
          .min(1, validationMessages.tooShort)
          .max(maxClientDataLength, validationMessages.tooLong),
        attestationObject: z
          .string()
          .min(1, validationMessages.tooShort)
          .max(maxAttestationLength, validationMessages.tooLong),
        transports: z
          .array(
            z
              .string()
              .min(1, validationMessages.tooShort)
              .max(maxTransportLength, validationMessages.tooLong),
          )
          .max(maxTransports, validationMessages.tooLong)
          .optional(),
      })
      .strict(),
  })
  .strict()
  .meta({ id: 'PasskeyRegistration' });

/** What `PublicKeyCredential.toJSON()` returns after `credentials.get()`. */
const authenticationResponseSchema = z
  .object({
    id: credentialIdSchema,
    rawId: credentialIdSchema,
    type: credentialTypeSchema,
    response: z
      .object({
        clientDataJSON: z
          .string()
          .min(1, validationMessages.tooShort)
          .max(maxClientDataLength, validationMessages.tooLong),
        authenticatorData: z
          .string()
          .min(1, validationMessages.tooShort)
          .max(maxAuthenticatorDataLength, validationMessages.tooLong),
        signature: z
          .string()
          .min(1, validationMessages.tooShort)
          .max(maxSignatureLength, validationMessages.tooLong),
        userHandle: credentialIdSchema.nullable().optional(),
      })
      .strict(),
  })
  .strict()
  .meta({ id: 'PasskeyAuthentication' });

export class PasskeyRegistrationDto extends createZodDto(
  registrationResponseSchema,
) {}

export class PasskeyAuthenticationDto extends createZodDto(
  authenticationResponseSchema,
) {}
