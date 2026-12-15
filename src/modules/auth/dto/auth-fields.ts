import { z } from 'zod';
import { validationMessages } from '../../../common/dto/validation-messages.js';
import { openApiExamples } from '../../../common/openapi/examples.js';

/** Longest opaque token, such as a refresh token or an emailed link, a request may carry. */
export const maxTokenLength = 512;

/** Longest redirect target accepted, in characters. */
export const maxRedirectLength = 2048;

/** Longest PKCE code challenge, the upper bound RFC 7636 allows. */
export const maxCodeChallengeLength = 128;

/** Longest OAuth `state` a client may hand back, in characters. */
export const maxStateLength = 512;

/**
 * The address an account signs up or signs in with. It is trimmed here and
 * normalized again by the users repository, the single place every read and
 * write compares.
 */
export const emailSchema = z
  .string()
  .trim()
  .pipe(
    z
      .email(validationMessages.invalidEmail)
      .max(320, validationMessages.tooLong),
  )
  .meta({
    description:
      'Account email address. It is trimmed and compared case-insensitively.',
    example: openApiExamples.email,
  });

/**
 * The password as typed: long enough to matter, short enough that the hash
 * stays cheap. Strength rules belong to the product, not the transport.
 */
export const passwordSchema = z
  .string()
  .min(8, validationMessages.tooShort)
  .max(128, validationMessages.tooLong)
  .meta({
    description: 'Password between 8 and 128 characters long.',
    example: openApiExamples.password,
  });
