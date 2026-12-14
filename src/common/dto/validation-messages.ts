import { i18nIssueMessage } from '@nestjs/i18n';

/**
 * The messages the request schemas of this app name, so a rule carries a key
 * instead of a sentence. `LocalizedZodValidationPipe` puts the key in the
 * `code` of a detail and its values in `params`, and the client renders the
 * catalog message in the language of the user.
 *
 * A rule passes the constant as its `message`:
 * `z.string().min(8, validationMessages.tooShort)`. The values a message
 * interpolates (`minimum`, `maximum`, ...) come from the issue itself, so the
 * constant carries none.
 */
export const validationMessages = {
  /** A string shorter than its rule allows. */
  tooShort: i18nIssueMessage('validation.too_small.string'),
  /** A list with fewer entries than its rule allows. */
  tooFew: i18nIssueMessage('validation.too_small.array'),
  /** A list with more entries than its rule allows. */
  tooMany: i18nIssueMessage('validation.too_big.array'),
  /** A string longer than its rule allows. */
  tooLong: i18nIssueMessage('validation.too_big.string'),
  /** A value that is not one of the accepted ones. */
  invalidValue: i18nIssueMessage('validation.invalid_value'),
  /** An address that is not an email. */
  invalidEmail: i18nIssueMessage('validation.email.invalid'),
  /** A string that is not a URL. */
  invalidUrl: i18nIssueMessage('validation.url.invalid'),
} as const;
