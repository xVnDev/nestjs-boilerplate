# STRIDE Threat Model — Authentication

> Phase 7.9 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This model covers the authentication surface only: sign-in, password
> reset/forgot, MFA, API keys, OIDC, and passkeys. It records existing controls
> and residual gaps; it is not a claim that every threat is eliminated.

## Method and trust boundaries

STRIDE categories:

- **S**poofing — pretending to be a user, provider, or service.
- **T**ampering — modifying data in transit or at rest.
- **R**epudiation — acting without an attributable record.
- **I**nformation disclosure — exposing secrets or personal data.
- **D**enial of service — exhausting an endpoint or account.
- **E**levation of privilege — obtaining rights beyond the account's role.

Trust boundaries:

1. Browser/client → API (public HTTP; cookies, bearer tokens, API keys).
2. API → PostgreSQL/Redis (credential store, tokens, audit, counters).
3. API → mail provider / OIDC provider / WebAuthn client (external identities).
4. CI/deployment → runtime (secrets, config, released artifacts).

Assets: password hashes, session/refresh tokens, TOTP secrets and recovery
codes, passkey material, API key secrets, `users.roles`, audit events, and the
production secrets (`JWT_SECRET`, `TOTP_ENCRYPTION_KEYS`, DB/Redis/mail).

## Sign-in

| STRIDE | Threat                                     | Existing mitigation                                                              | Status / residual gap                                                                   | Evidence                                                                               |
| ------ | ------------------------------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| S      | Credential stuffing / brute force          | Per account+IP counting, backoff/lockout, global throttler, 429 + `Retry-After`  | Fail-open on Redis error is documented; edge/WAF rate limiting is outside repo          | `login-attempts.service.ts`, `throttler.config.ts`, `test/security.e2e-spec.ts`        |
| S      | Account enumeration                        | Failed sign-in returns a generic `invalid_credentials`                           | Email-change 409 still confirms an address cannot be used (see ASVS gap)                | `auth.controller.ts`, `me.controller.ts`                                               |
| S      | Breached password reuse                    | HIBP k-anonymity check, Redis cache, policy applied on reset/change              | Fail-open/fail-closed mode is configurable; provider outage handling needs ops decision | `breach-check.service.ts`, `password-policy.service.ts`                                |
| T      | Modified sign-in request / mass assignment | Strict Zod DTOs, types/format validation, body-size limit                        | None in app scope                                                                       | `dto/sign-in.dto.ts`, `test/security.e2e-spec.ts`                                      |
| T      | CSRF on cookie session                     | Double-submit CSRF for cookie-auth routes, SameSite config                       | Sign-in itself is not cookie-authenticated; CSRF applies to subsequent cookie routes    | `csrf.setup.ts`, `test/csrf.e2e-spec.ts`                                               |
| R      | "I did not sign in"                        | `auth.sign_in.succeeded/failed` audit events with ip/user-agent; new-device mail | Audit retention 90 days; no external SIEM export in repo                                | `security-events.ts`, `auth-security.listener.ts`, `security-notifications.service.ts` |
| I      | Password/token leakage in logs             | Pino redaction of credential-like keys; audit metadata redaction                 | Platform log retention is outside repo                                                  | `logger.config.ts`, `security-events.service.ts`                                       |
| I      | Password hash exposure                     | scrypt via `@nestjs/authentication`, rehash on weaker params                     | DB access control is infrastructure evidence                                            | `credentials.service.ts`, `auth.config.ts`                                             |
| D      | Login endpoint exhaustion                  | Throttler + lockout + cache counters                                             | Distributed edge blocking not evidenced in repo                                         | `test/rate-limit.e2e-spec.ts`                                                          |
| E      | Role injection at sign-in                  | Roles come from DB, never from request body; strict DTO rejects extra fields     | None in app scope                                                                       | `test/authorization.e2e-spec.ts`, `users.policy.ts`                                    |

## Password reset / forgot password

| STRIDE | Threat                              | Existing mitigation                                                                                                    | Status / residual gap                                                        | Evidence                                                                        |
| ------ | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| S      | Attacker resets another account     | Token sent only to verified address; single-use, short TTL                                                             | Mailbox compromise is out of app scope                                       | `account-mail.service.ts`, `password-reset.handler.ts`, `test/mail.e2e-spec.ts` |
| S      | Account existence probe via forgot  | Always returns the same `202` response                                                                                 | None in app scope                                                            | `test/security.e2e-spec.ts`                                                     |
| T      | Token replay / modification         | Single-use email token, expiry; policy and breach check are enforced before the token is consumed                      | Pending email tokens are not deleted on account deletion (see 7.4)           | `password-reset.handler.ts`, `data-retention.md`                                |
| R      | Reset without trace                 | `auth.password.reset` audit event                                                                                      | 90-day retention; export if needed for investigations                        | `security-events.ts`, `test/audit.e2e-spec.ts`                                  |
| I      | Token/password in logs or mail body | Redaction; mail content contains link, not password                                                                    | Dev `.eml` files are local only; production mail retention is provider-side  | `logger.config.ts`, `docs/security/email-deliverability.md`                     |
| D      | Reset-mail spam                     | Verification/reset cooldown and global throttler                                                                       | Cooldown is set only after transport accepts the message                     | `account-mail.service.ts`, `throttler.config.ts`                                |
| E      | Weak password after reset           | Password policy + breach check apply to reset; password reset updates `password_changed_at` and revokes other sessions | Exact revocation semantics are package/flow dependent; covered by auth tests | `credentials.service.ts`, `test/auth.e2e-spec.ts`                               |

## MFA (TOTP, recovery codes, MFA-required routes)

| STRIDE | Threat                               | Existing mitigation                                                                              | Status / residual gap                                   | Evidence                                                             |
| ------ | ------------------------------------ | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | -------------------------------------------------------------------- |
| S      | Stolen password used alone           | TOTP verification and recovery codes; MFA-required routes reject API keys                        | No policy forcing MFA for every admin/staff account yet | `mfa.controller.ts`, `mfa-flow.spec.ts`, `test/auth-mfa.e2e-spec.ts` |
| S      | Recovery-code spraying               | Codes are hashed and single-use; failure limit/lockout window                                    | No per-code attempt alerting in repo                    | `mfa_recovery_codes` entity/migration, `login-attempts.config.ts`    |
| T      | Secret theft from DB                 | TOTP secrets encrypted with configured keys; key rotation supported                              | No automated rotation runbook (7.5/7.6)                 | `auth.config.ts`, `mfa_authenticator.entity.ts`                      |
| R      | MFA changes unlogged                 | `mfa.enrollment_started/enrolled/enrollment_failed/verified/verification_failed/disabled` events | Retention applies                                       | `security-events.ts`, `auth-security.listener.ts`                    |
| I      | Secret in logs/audit                 | Redaction; event metadata never includes the secret                                              | Same platform-retention caveat                          | `logger.config.ts`, `security-events.service.ts`                     |
| D      | MFA verification flood               | MFA failure limit and lockout window                                                             | Edge limiting still outside repo                        | `auth.config.ts`, `test/auth-mfa.e2e-spec.ts`                        |
| E      | API key bypass of MFA-required route | MFA-required routes explicitly reject API-key authentication                                     | Applies only to routes marked MFA-required              | `mfa-flow.spec.ts`, `auth-stack.module.ts`                           |

## API keys

| STRIDE | Threat                                        | Existing mitigation                                                      | Status / residual gap                                                                        | Evidence                                                |
| ------ | --------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| S      | Stolen key replay                             | Secret shown once; DB stores SHA-256 hash; expire/revoke checks          | Revoked/expired rows are not purged (7.4)                                                    | `api-keys.repository.ts`, `test/api-keys.e2e-spec.ts`   |
| T      | Scope/name injection                          | Strict DTO, enum scopes, length limits                                   | Default when scopes omitted is both `read` and `write` — prefer explicit least privilege     | `api-key.dto.ts`, `api-key.types.ts`                    |
| R      | Key misuse untraceable                        | `auth.api_key.created/revoked` events, `last_used_at`, owner via user id | `last_used_at` is throttled to once a minute; no per-request audit                           | `api-key.entity.ts`, `security-events.ts`               |
| I      | Secret returned repeatedly / stored plaintext | Only `CreatedApiKeyDto` includes `key`; list/get responses omit it       | Logs must not capture the create response                                                    | `api-key.dto.ts`, `logger.config.ts`                    |
| D      | Flood with many keys                          | Global throttler; expiry default 90 days                                 | No cap on active key count or purge job                                                      | `api-keys.controller.ts`, `data-retention.md`           |
| E      | read key used for writes                      | Scope checked by the API key auth provider; `read` covers GET/HEAD       | Admin/staff role is not granted by a key — the key belongs to a user whose roles still apply | `api-key-auth.provider.ts`, `test/api-keys.e2e-spec.ts` |

## OIDC (Google sign-in / account linking)

| STRIDE | Threat                                       | Existing mitigation                                                                                                          | Status / residual gap                                                      | Evidence                                            |
| ------ | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | --------------------------------------------------- |
| S      | Attacker claims another account via provider | Only provider-verified email is trusted; unverified local accounts must sign in with password and link from the account page | Provider account takeover is out of app scope                              | `account-linker.handler.ts`                         |
| S      | Login CSRF / state mismatch                  | State/nonce handled by `@nestjs/authentication` OIDC flow; short-lived `oidc_logins` rows                                    | Provider configuration and redirect URI allow-list are deployment evidence | `oidc.module.ts`, `auth.config.ts`                  |
| T      | Link to wrong account                        | `linkTo` must be the signed-in user; conflict rejected if identity already linked elsewhere                                  | None in app scope                                                          | `account-linker.handler.ts`                         |
| R      | Linking unlogged                             | Sign-in/identity events flow through the security-event bus                                                                  | No dedicated `identity.linked` event type exists (gap)                     | `security-events.ts`                                |
| I      | Profile leakage                              | Minimal profile use; audit redaction                                                                                         | Provider data-retention settings are outside repo                          | `docs/security/data-retention.md`                   |
| D      | OIDC state table exhaustion                  | `oidc_logins` TTL ~10 min and opportunistic cleanup                                                                          | No hard row cap documented                                                 | `data-retention.md`                                 |
| E      | Unverified email gets staff/admin            | Role assignment remains admin-only; OIDC login cannot change roles                                                           | Role review still required (7.6)                                           | `users.policy.ts`, `test/authorization.e2e-spec.ts` |

## Passkeys / WebAuthn

| STRIDE | Threat                          | Existing mitigation                                                                    | Status / residual gap                                             | Evidence                                                 |
| ------ | ------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | -------------------------------------------------------- |
| S      | Phished credential              | WebAuthn is origin-bound; challenge-based registration/authentication                  | Relying-party ID/origin config is deployment evidence             | `passkey.controller.ts`, `test/auth-passkey.e2e-spec.ts` |
| T      | Challenge replay                | Single-use, short-TTL `passkey_challenges` rows                                        | No hard row cap documented                                        | `data-retention.md`                                      |
| R      | Passkey changes unlogged        | MFA/passkey changes accompany security events (see MFA route/flow)                     | No dedicated `passkey.registered/deleted` event type exists (gap) | `security-events.ts`, `passkey.controller.ts`            |
| I      | Credential material exposure    | Public key/credential id stored; private key stays on client; secrets redacted in logs | Client device security is out of scope                            | `passkey.entity.ts`, `logger.config.ts`                  |
| D      | Challenge flooding              | Challenge TTL ~5 min and opportunistic cleanup                                         | No per-IP cap specific to passkey routes beyond global throttler  | `throttler.config.ts`                                    |
| E      | Passkey used to gain extra role | Passkey authenticates an existing user; roles come from DB and policy checks           | Admin passkeys inherit admin role — see access review             | `users.policy.ts`, `test/authorization.e2e-spec.ts`      |

## Cross-cutting controls

- Deny-by-default guard and `@Public()` exceptions: `auth-stack.module.ts`.
- Strict schemas and standardized errors: `localized-zod-validation.pipe.ts`,
  `i18n-exception.filter.ts`.
- Security headers, CORS, CSRF, request id: `common/setup/*`, `main.ts`.
- Audit trail and 90-day retention: `security-events.*`,
  `security-events-retention.job.ts`.
- CI supply chain: dependency review, SBOM artifact, CodeQL, SonarQube
  (`.github/workflows/ci.yml`).

## Prioritized residual risks

1. No role-based MFA enforcement for admin/staff (7.6/access review).
2. Email-change response still confirms an address is unusable (ASVS V2.5.2).
3. No hard purge for tombstones, expired tokens, API keys, or passkey
   challenges beyond opportunistic cleanup (7.4).
4. No dedicated audit event types for OIDC linking or passkey changes.
5. Deployment-level evidence missing: TLS, WAF/edge rate limits, provider
   configuration, log/metric retention (7.11).
6. No DAST or automated threat-model regression scan; CodeQL/Sonar cover static
   analysis only.

## Review cadence

Revisit this model when authentication flows change, after any SEV-1/SEV-2
incident, and at each quarterly access review. Link the review ticket and any
control changes in the evidence index (7.11).
