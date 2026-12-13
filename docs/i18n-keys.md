# i18n keys

Every user-facing string lives in a catalog under `src/i18n/<locale>/<namespace>.json`.
The file name is the first segment of the key: `en/auth.json` holds the keys
under `auth.*`, so its JSON never repeats `auth` at the root.

## Convention

```
namespace.section.key
```

- **namespace**: the catalog file (`common`, `auth`, `errors`, `validation`,
  `mail`).
- **section**: the nested objects inside the file. A section groups the strings
  of one screen or one rule (`auth.password`, `errors.http`).
- **key**: the leaf. Error codes stay in `snake_case` so they match the
  `errorCode` of a response (`errors.auth.invalid_credentials`); every other
  segment is `lowerCamelCase` (`mail.verifyEmail.subject`).

Examples:

| Key                        | File              | Meaning                          |
| -------------------------- | ----------------- | -------------------------------- |
| `common.greeting`          | `common.json`     | greeting with a `{name}` slot    |
| `auth.password.tooShort`   | `auth.json`       | password policy message          |
| `errors.http.401`          | `errors.json`     | message for a `401` response     |
| `validation.email.invalid` | `validation.json` | Zod message for an email field   |
| `mail.verifyEmail.subject` | `mail.json`       | subject of the verification mail |

## Rules

- **Stable keys**: a key is never renamed once a release ships it; add a new key
  instead. The `errorCode` of a response and the catalog keys move together.
- **Placeholders** use `{name}` and are filled by `I18nService#t(key, params)`.
  A key and its placeholders are one contract: changing the placeholders means
  adding a new key.
- **No English in code**: a schema, filter or mail class names a key, it does
  not carry a sentence.
- **Every locale has every namespace.** `en` is the default; `vi` and `pl` must
  hold the same keys. A parity spec fails the build when one is missing.
- **Empty namespaces are valid** (`{}`), so a catalog can land before its
  strings.

## Validation keys

`validation.json` holds the messages of refused requests. `validation.failed`
is the summary of every `400`; the rest name one rule of the schema.

A schema names a key with `i18nIssueMessage()`: `z.email(i18nIssueMessage('validation.email.invalid'))`.
A message that is not a key is looked up as `validation.<code>.<format>`,
`validation.<code>.<origin>` and `validation.<code>` in turn
(`validation.too_small.string` matches a `.min()` on a string), so a schema can
name a key, a plain key, or nothing at all. Whichever wins, `LocalizedZodValidationPipe`
puts it in the `details[].code` of the response, next to the dotted
`details[].field` and the values the message interpolates in `details[].params`.
The client renders the message from the key, so the response carries no English.

## Auth and mail keys

`auth.json` holds the `auth.errors.<code>` messages the filter answers with and
the `auth.password.<rule>` messages a refused password names
(`required`, `whitespace`, `tooShort`, `tooLong`, `breached`,
`checkUnavailable`). The password service returns those keys, with the bounds
in `params`, so no sentence lives in the service.

`mail.json` holds the subject of each mail, under the camelCase name of its
class: `mail.verifyEmail.subject`, `mail.passwordReset.subject`,
`mail.accountLocked.subject`. The body of a mail is a template in
`src/mail/templates`, not a catalog entry: it needs a layout and a
locale-specific file, and the mail class asks the catalog for its subject only.

## Locales

The supported list comes from `I18N_SUPPORTED_LOCALES` (default `en,vi,pl`),
`I18N_DEFAULT_LOCALE` picks the fallback. Outside production a missing key
throws; in production it falls back to the default locale so a request never
breaks over a translation.

`POST /auth/sign-up` stores the locale the request resolved to on the account
(`users.locale`), so mail sent later can use the language the customer signed
up in. An account created without a request locale, and a row written before
the column existed, fall back to `en`; Phase 5 backfills the column and makes
it required.

`test/i18n.e2e-spec.ts` sends the same refused body, unauthenticated request
and over-limit request in `vi` and `pl`, and expects the translated message of
each envelope (`validation.failed`, `auth.errors.missing_credentials`,
`errors.http.429`). A key that stops resolving, or a layer that falls back to
English, fails there.
