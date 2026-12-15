# Data Retention and Deletion (Draft)

> Phase 7.4 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This document describes what the application stores, how long it is kept by
> current code/config, how it is deleted, and how to handle a deletion request.
> It is a **draft**: legal basis, backup retention, and production log retention
> require an organizational decision.

## Scope

Application-managed data:

- PostgreSQL: accounts, credentials, sessions, tokens, API keys, audit events.
- Redis/shared cache: login-failure counters and notification dedupe keys.
- Logs: Pino JSON logs to stdout (platform collects/retains them).
- Mail: delivered by transport; app does not store message copies except local
  `.eml` files in development.

Out of scope (must be documented by Ops/Legal): PostgreSQL backups, Redis
snapshots, mail-provider logs/bounces, platform logs, metrics/traces retention.

## Data inventory and retention

Defaults below come from code/config. Environment variables can change them.

| Data                                                     | Storage                                    | Retention / condition                                       | Cleanup                                                                                                       |
| -------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Active account (`email`, roles, locale, `password_hash`) | `users`                                    | Until account deletion or admin action                      | —                                                                                                             |
| Deleted account tombstone (anonymized)                   | `users` row with `deleted_at`              | **No hard-delete TTL yet** (gap)                            | `DELETE /me` anonymizes immediately; no purge job                                                             |
| External identities (Google, etc.)                       | `user_identities`                          | While linked                                                | Deleted during `DELETE /me`; re-login with same identity creates a new account                                |
| Login sessions                                           | `sessions`                                 | 7d absolute, 1d idle (`AUTH_SESSION_ABSOLUTE_TTL/IDLE_TTL`) | Revoked on sign-out/delete; expired rows cleaned opportunistically when new sessions are created              |
| Refresh tokens/families                                  | `refresh_tokens`, `refresh_token_families` | 30d token, 90d family absolute (`AUTH_REFRESH_TOKEN_*`)     | Revoked on sign-out/delete/reuse detection; expired rows cleaned opportunistically when new tokens are issued |
| Email verification tokens                                | `email_tokens`                             | 24h                                                         | Expired rows cleaned opportunistically; **not explicitly deleted on account deletion** (gap)                  |
| Password reset tokens                                    | `email_tokens`                             | 1h                                                          | Same as above                                                                                                 |
| Magic links/codes                                        | `magic_links`, `magic_link_codes`          | 15 min (`AUTH_MAGIC_LINK_TTL/CODE_TTL`)                     | Opportunistic cleanup, capped at 10,000 rows per table                                                        |
| Handoff state                                            | `handoffs`                                 | 2 min (`AUTH_HANDOFF_TTL`)                                  | Opportunistic cleanup                                                                                         |
| OIDC login state                                         | `oidc_logins`                              | 10 min                                                      | Opportunistic cleanup                                                                                         |
| WebAuthn challenges                                      | `passkey_challenges`                       | 5 min                                                       | Opportunistic cleanup                                                                                         |
| TOTP secrets/recovery codes                              | `mfa_authenticators`, `mfa_recovery_codes` | While MFA enabled                                           | Deleted on MFA disable or account deletion; recovery codes stored hashed                                      |
| MFA failures                                             | `mfa_failures`                             | 15 min lockout window (`AUTH_MFA_LOCKOUT_WINDOW`)           | Cleaned by user during checks                                                                                 |
| Passkeys                                                 | `passkeys`                                 | Until removed by user/deletion                              | Deleted during `DELETE /me`                                                                                   |
| API keys                                                 | `api_keys` (`hash`, name, scopes, expiry)  | Expires after 90 days by default; revoked rows remain       | Provider rejects expired/revoked keys; **no purge job for old rows** (gap)                                    |
| Security audit events                                    | `security_events`                          | **90 days** (`AUTH_SECURITY_EVENTS_RETENTION_DAYS`)         | Daily 03:00 cron purges rows older than cutoff (`security-events-retention.job.ts`)                           |
| Login failure / stuffing counters                        | Cache keys `login:*`, `stuffing:*`         | 15 min / 1 hour TTL                                         | Cache TTL expiry; keys contain normalized email and normalized IP                                             |
| New-device notification dedupe                           | Cache key `auth:new-sign-in:*`             | 24h TTL                                                     | Cache TTL expiry; stores user id + fingerprint hash                                                           |
| Verification-mail cooldown                               | Cache key `auth:email-verification:*`      | 60s                                                         | Cache TTL expiry                                                                                              |
| Request/application logs                                 | stdout / log platform                      | Platform-defined (**not set in repo**)                      | Pino redacts secrets (`password/token/secret/authorization/cookie/hash/credential/api-key/session/passwd`)    |
| Mail content                                             | SMTP/Resend provider                       | Provider-defined                                            | App stores no copy outside dev `.eml` files                                                                   |

## Account deletion flow (`DELETE /me`)

Implementation: `src/modules/users/controllers/me.controller.ts`.

The flow is fail-closed and runs in this order:

1. Verify current password; require MFA verification when MFA is enabled.
2. Revoke all sessions and refresh-token families (`signOutEverywhere`) and clear cookie.
3. Disable MFA (delete TOTP secret and recovery codes).
4. Delete every passkey.
5. Revoke all active API keys (`revoked_at`), keeping rows for history.
6. Anonymize the `users` row (soft delete): set `deleted_at`/`disabled_at`, replace
   email with `deleted-<id>@invalid`, clear `password_hash`, `roles`, `locale`,
   `last_login_at`, `email_verified(_at)`.
7. Delete `user_identities` so external login cannot resolve the deleted account.
8. Emit `auth.account.deleted` audit event (includes `apiKeysRevoked`, no email).

After this, no credential can authenticate the account. Remaining traces:
`security_events` (user id kept until retention purge), revoked API keys, revoked
refresh tokens/sessions, and possibly pending email tokens until opportunistic
cleanup.

## Deletion request procedure (manual, until admin flow exists)

1. **Verify requester identity** outside the app (support ticket, known email,
   or legal process). Do not use API responses to confirm account existence.
2. **If the user can authenticate**: instruct them to call `DELETE /me` with
   password + MFA/confirmation as required.
3. **If the user cannot authenticate**: an operator runs the same anonymization
   flow through an admin/support runbook (future admin endpoint). Record the
   ticket id, operator, timestamp, and affected user id in the internal ticket.
4. **Revoke active access**: confirm sessions/refresh tokens/API keys are revoked.
5. **Check data stores**:
   - PostgreSQL: user row is anonymized (`deleted-*` email, `deleted_at` set).
   - Redis: session/token cache entries expire naturally; no manual action unless
     incident response requires it.
   - Logs/backups/mail provider: follow platform retention process (gap).
6. **Respond** within the SLA defined by Legal/Privacy (recommended: acknowledge
   within 3 business days, complete within 30 days unless law requires otherwise).
7. **Record evidence**: ticket, anonymized user id, date completed, systems checked.

## Gaps and required decisions

- **Tombstone TTL**: decide hard-delete/purge window for anonymized `users`
  (e.g. 30/90 days after `deleted_at`) and cascade cleanup for related rows.
- **Token/API-key purge job**: add scheduled cleanup for expired/revoked
  `refresh_tokens`, `email_tokens`, `api_keys`, `sessions`, and orphaned rows.
- **Delete pending email tokens on account deletion**: remove `email_tokens` in
  the `DELETE /me` flow.
- **Backups/logs/providers**: define retention and deletion request handling for
  PostgreSQL backups, log platform, metrics/traces, and mail provider.
- **Legal basis and SLA**: confirm PDPD/GDPR applicability, lawful basis,
  consent/notice, DSR SLA, and exceptions (fraud, accounting, legal hold).
- **Verification tests**: add tests for tombstone purge and pending-token cleanup
  when implemented.

## References

- Roadmap: [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md)
- Delete flow: `src/modules/users/controllers/me.controller.ts`
- User repository: `src/modules/users/users.repository.ts`
- Security event retention job: `src/modules/auth/jobs/security-events-retention.job.ts`
- Migration tests: `test/migrations.e2e-spec.ts`
