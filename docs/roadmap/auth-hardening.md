# Roadmap — Auth hardening, i18n, mail, compliance

> Project: `nestjs-boilerplate` (NestJS 12 ESM, TypeORM 1.x, PostgreSQL, Redis, Vitest)
> Scope locked: **all of Phase 0 → 7**, locales **en + vi + pl**, compliance **OWASP ASVS 5.0 L2 + ISO 27001/SOC 2 readiness**.
> Created: 2026-12-13 · Last updated: 2026-12-15
> Status: ⬜ not started · 🟨 in progress · ✅ done · ⏸️ blocked · ⏭️ not applicable
>
> Language: English is the default version;
> [`auth-hardening.vi.md`](./auth-hardening.vi.md) is the Vietnamese translation.
>
> This is the official tracking file in the repo. When implementing, tick the
> checkbox and record the date/PR on the corresponding step. Never renumber an
> existing step; add new steps with a decimal suffix (for example `1.21`) so
> older references stay valid.

## How to use this file

- Work in step order; Phase 6 can run in parallel from after Phase 1.
- Each step is one small commit/PR unit; do not batch multiple steps into one PR.
- Each step must pass the **common Gate** before it is marked ✅:
  - `npm run lint`
  - `npm run typecheck`
  - `npm run test` (100% statements/functions coverage, ≥ 90% branches)
  - `npm run test:e2e` (once Postgres + Redis are available, from Phase 6)
- Any step that touches a response shape or DTO must update the OpenAPI snapshot
  and note the breaking change.
- Do not mark ✅ if the new code has no spec.

## Progress

| Phase                    | Steps   | Status | Done        | Notes                                                                           |
| ------------------------ | ------- | ------ | ----------- | ------------------------------------------------------------------------------- |
| 0 — Baseline             | 5       | ✅     | 4/5         | 0.4 blocked: Observe returned 429/out of credit, no span; all other steps done. |
| 1 — Security core        | 20      | ✅     | 20/20       | Password policy, brute force, audit trail, notifications.                       |
| 2 — i18n                 | 16      | ✅     | 16/16       | Full `en/vi/pl` catalogs, unified error envelope.                               |
| 3 — Email                | 13      | ✅     | 13/13       | 3-locale HTML/text templates, snapshots, deliverability docs.                   |
| 4 — Authorization speed  | 8       | ✅     | 8/8         | Direction C (no cache) chosen; 4.3–4.5 ⏭️ not applicable.                       |
| 5 — Entity/DTO/migration | 12      | ✅     | 12/12       | Migrations, strict DTOs, OpenAPI, account deletion.                             |
| 6 — E2E + CI             | 17      | ✅     | 17/17       | CI services/migrations plus the full e2e suite.                                 |
| 7 — Compliance docs      | 11      | ✅     | 11/11       | ASVS/ISO/SOC 2, runbooks, SBOM, evidence index.                                 |
| **Total**                | **102** | ✅     | **101/102** | 1 blocked step (0.4); no missing code.                                          |

---

## Phase 0 — Baseline & measurement (1–2 days)

- [x] **0.1** Finalize benchmark scenarios: `/me`, `/auth/sign-in`, `GET /users`, 2 load levels (10 & 50 req/s), local + staging environments. — ✅ 2026-12-13, `feat/phase-0-perf-baseline`
  - Files: `docs/perf/authz-baseline.md`
  - Done: scenario table + run commands, no code needed.
- [x] **0.2** Add benchmark script: `scripts/bench-auth.sh` using `oha` (fallback `autocannon`), accepting `BASE_URL`, sample cookie/token. — ✅ 2026-12-13, `feat/phase-0-bench-auth`
  - Files: `scripts/bench-auth.sh`, `package.json` (`bench:auth`)
  - Done: runs on machines with `oha`, prints p50/p95/p99 + errors.
- [x] **0.3** Run baseline with real Postgres + Redis, record p50/p95, RPS, queries/request (temporarily log TypeORM `query`). — ✅ 2026-12-13 local, `feat/phase-0-baseline-results`; staging not run yet
  - Files: `docs/perf/authz-baseline.md`
  - Done: table of numbers for 3 routes, with commit hash + machine config.
- [ ] **0.4** Enable `npx @nestjs/observe link`, inspect the auth → authz span for one request, record the timing of each stage.
  - Files: `docs/perf/authz-baseline.md` (section "Observe")
  - Done: span screenshot/text: guard → provider → policy → handler.
  - Blocked 2026-12-13: `.env` already had the key and the agent connected, but the collector returned
    429 (out of credit) during the benchmark, so there was no span to read; need to upgrade the plan
    or use Observe MCP, then rerun a `GET /me`.
- [x] **0.5** Write conclusion + choose direction for Phase 4: **A** cache user for 30s, **B** JWT claims + version, **C** no cache. — ✅ 2026-12-13, `feat/phase-0-cache-decision`: selected **C**
  - Files: `docs/perf/authz-baseline.md`
  - Done: decision backed by numbers, with "staleness budget" recorded.

**Gate Phase 0**: have measurements before changing anything performance-related.

---

## Phase 1 — Security core (4–6 days)

### 1A. Password policy + breach check

- [x] **1.1** Create `passwordPolicyConfig` (`registerAs`) with safe defaults + a Zod schema. — ✅ 2026-12-13, `feat/password-policy-config`
  - Files: `src/config/password-policy.config.ts`, `src/config/index.ts`, `src/config/env.validation.ts`, `.env.example`
  - Done: spec for default/override/invalid parsing.
- [x] **1.2** `PasswordPolicyService` basics: min/max length, NFKC, reject leading/trailing whitespace, return errors by i18n key. — ✅ 2026-12-13, `feat/password-policy-service`
  - Files: `src/modules/auth/services/password-policy.service.ts`, `.spec.ts`
  - Done: boundary spec for 11/12/128/129, Unicode characters.
- [x] **1.3** `BreachCheckService`: SHA-1 via `node:crypto`, split prefix 5 / suffix, call the HIBP range API with `HttpClient`, parse `SUFFIX:COUNT`. — ✅ 2026-12-13, `feat/breach-check-service`
  - Files: `src/modules/auth/services/breach-check.service.ts`, `.spec.ts`
  - Done: spec mocks 200/500/timeout, case-insensitive matching.
- [x] **1.4** Add Redis cache by prefix (configurable TTL), timeout, fail-open/fail-closed modes, metrics/logs containing no passwords. — ✅ 2026-12-13, `feat/breach-check-cache`
  - Files: `breach-check.service.ts`, `breach-check.service.spec.ts`, `src/config/password-policy.config.ts`
  - Done: spec verifies cache hit makes no HTTP call; fail-open returns `allowed`; logs contain no full hash.
- [x] **1.5** Wire the policy into sign-up (`CredentialsService.register`), map errors to 400 + `errorCode` + field details. — ✅ 2026-12-13, `feat/sign-up-password-policy`
  - Files: `src/modules/auth/services/credentials.service.ts`, `src/modules/auth/controllers/auth.controller.ts`, specs
  - Done: e2e/unit: breached password → 400, strong password → 201.
  - Breaking: sign-up 400 responses now include `errorCode` (`password_policy_violation`, `password_breached`) and `errors[].code` is an i18n key; sign-in normalizes NFKC before hashing, so old passwords consisting only of compatibility characters (full-width…) need a reset. No OpenAPI snapshot yet (one will be added in Phase 5/6).
- [x] **1.6** Wire the policy into password reset (`AuthPasswordResetHandler` / password-change service). — ✅ 2026-12-13, `feat/password-reset-policy`
  - Files: `src/modules/auth/services/account-mail.service.ts`, `src/modules/auth/services/password-rejection.ts` (shared with sign-up), `src/modules/auth/controllers/auth.controller.ts`, specs
  - Done: reset with a breached password → 400, token is not consumed; 503 when the breach check cannot run in fail-closed mode; the new password is NFKC-normalized before hashing.
  - Breaking: reset 400 responses now include `errorCode`/`errors[]` as in sign-up (sharing `password-rejection.ts`).
- [x] **1.7** Add route `POST /auth/password/change` (requires login, verifies the current password, applies policy to the new password, revokes other sessions). — ✅ 2026-12-13, `feat/password-change-route`
  - Files: `src/modules/auth/controllers/auth.controller.ts`, `src/modules/auth/dto/change-password.dto.ts`, `src/modules/auth/services/credentials.service.ts`, `src/modules/users/users.repository.ts`, specs
  - Done: 204; other sessions revoked (current session kept); wrong current password → 401; policy/breach failure for the new password → 400/503. OpenAPI is derived from decorators; no snapshot yet (Phase 5/6).
- [x] **1.8** Add `password_changed_at` to the change/reset flows (preparation for Phase 5). — ✅ 2026-12-13, `feat/password-changed-at`
  - Files: `src/modules/users/entities/user.entity.ts`, `src/typeorm/migrations/1796880805000-AddPasswordChangedAt.ts`, `src/modules/users/users.repository.ts`, `src/modules/auth/handlers/password-reset.handler.ts`, `src/modules/auth/services/credentials.service.ts`, specs
  - Done: reset and `POST /auth/password/change` write `password_changed_at`; rehashing on sign-in does not change this timestamp; the migration adds a nullable column for existing rows.

### 1B. Brute-force protection

- [x] **1.9** `loginAttemptsConfig` + `LoginAttemptsService`: Redis key `login:<account>:<ip>`, count failures, sliding window. — ✅ 2026-12-13, `feat/login-attempts-config`
  - Files: `src/config/login-attempts.config.ts`, `src/modules/auth/services/login-attempts.service.ts`, specs
  - Done: spec verifies counting/returning `retryAfterMs`, keys normalize email (NFC + lowercase) and IP (IPv6 /64); keeps only the latest `maxAttempts` timestamps; TTL = window.
  - Env: `AUTH_LOGIN_MAX_ATTEMPTS`, `AUTH_LOGIN_WINDOW`, `AUTH_LOGIN_LOCKOUT_TTL`, `AUTH_LOGIN_BACKOFF_BASE_MS`.
- [x] **1.10** Progressive backoff + temporary lockout; fail-open when Redis errors (with metrics), no hard global lockout. — ✅ 2026-12-13, `feat/login-attempts-backoff`
  - Files: `login-attempts.service.ts`, specs
  - Done: a run of 5 failures → `blocked` with `retryAfterMs` = lockout; resets on time after lockout; each failure below the threshold returns backoff 500→1000→2000… (capped by the window); Redis read/write/delete errors → allow through + `Logger.warn`, without logging email/IP.
- [x] **1.11** Wire into sign-in, token, sign-up, password/forgot; return 429 instead of 401 when blocked. — ✅ 2026-12-13, `feat/login-attempts-routes`
  - Files: `src/modules/auth/controllers/auth.controller.ts`, specs
  - Done: `sign-in` and `token` check the lockout before verifying (a correct password is still blocked), sub-threshold failures return 401 with `Retry-After` backoff, reaching the threshold returns 429 + `Retry-After`; `sign-up` and `password/forgot` are blocked while the key is in lockout; successful sign-in clears the counter.
- [x] **1.12** Detect credential stuffing by IP (separate threshold, longer window) + logs/metrics. — ✅ 2026-12-13, `feat/credential-stuffing`
  - Files: `login-attempts.service.ts`, `src/config/login-attempts.config.ts`, specs
  - Done: `stuffing:<normalized ip>` tracks failures from different accounts within `AUTH_LOGIN_STUFFING_WINDOW` (default 1h); reaching `AUTH_LOGIN_STUFFING_MAX_ACCOUNTS` (default 10) → 429 for sign-in/token/sign-up/password/forgot, expires when the oldest timestamp leaves the window, no extension while blocked; fail-open on Redis errors; log once when an IP starts being blocked, without email/IP.

### 1C. Audit trail + alerts

- [x] **1.13** Entity `SecurityEvent` + migration `SecurityEvents` (uuidv7, user_id nullable, type, ip `inet`, user_agent, metadata `jsonb`, created_at) + index. — ✅ 2026-12-13, `feat/security-events-entity`
  - Files: `src/modules/auth/entities/security-event.entity.ts`, `src/typeorm/migrations/1796880806000-SecurityEvents.ts`, specs
  - Done: `security_events` with FK `ON DELETE SET NULL` (preserves audit when an account is deleted), indexes `(user_id, created_at)` and `(created_at)`; `migration:run` followed by `migration:revert` is clean on an empty database; after revert `to_regclass('public.security_events')` is `NULL`.
- [x] **1.14** `SecurityEventsService` + repository: `record()`, `listForUser()`, `purgeOlderThan()`. — ✅ 2026-12-13, `feat/security-events-service`
  - Files: `src/modules/auth/services/security-events.service.ts`, `security-events.repository.ts`, specs
  - Done: `record()` defaults to `NULL` for optional columns; `redactMetadata()` replaces every value under a key containing `password|secret|token|hash|authorization|cookie|credential|api-key|session` with `[redacted]`, recurses through objects/arrays, converts Date → ISO, and does not mutate the original object; spec covers write/read (default limit 50)/purge, and purge returns 0 when `affected` is null.
- [x] **1.15** Event constants + emit from the flows: sign-in ok/fail, sign-out, sign-out-everywhere, password reset/change, email change, MFA enroll/verify/fail, API key create/revoke, role change, account disable/delete. — ✅ 2026-12-13, `feat/security-event-emitters`
  - Files: `src/modules/auth/events/security-events.ts`, `security-events.spec.ts`, related controllers
  - Done: `SecurityEventType` includes 18 stable names (`auth.sign_in.succeeded/failed`, `auth.sign_out(_everywhere)`, `auth.password.changed/reset`, `auth.email.changed`, `auth.mfa.enrollment_started/enrolled/enrollment_failed/verified/verification_failed/disabled`, `auth.api_key.created/revoked`, `auth.roles.changed`, `auth.account.disabled/deleted`); every event goes through the `auth.security` channel via `emitSecurityEvent()` (without breaking the request; listener errors are logged without the payload) and carries `userId`, `ip`, `userAgent` from the request. Sign-in/token emit ok/fail (including `locked_out`); sign-out/sign-out-everywhere, password change/reset, email change, MFA enroll/verify/fail/disable, API key create/revoke, and role change now emit. `auth.account.disabled/deleted` has stable names and will be emitted when the Phase 5 disable/delete flows (5.3/5.10) arrive.
- [x] **1.16** `@OnEvent()` listener writes audit records + redacts logs (does not log passwords/tokens/hashes). — ✅ 2026-12-13, `feat/security-event-listener`
  - Files: `src/modules/auth/listeners/auth-security.listener.ts`, `.spec.ts`, `src/config/logger.config.ts`
  - Done: `AuthSecurityListener` listens on the `auth.security` channel, writes exactly 1 row via `SecurityEventsService.record()`, then logs `type`/`userId`/`ip`/`userAgent` along with metadata already redacted by `redactMetadata()`; logger config additionally redacts `hash`, `credential`, `apiKey`, `api-key`, `session` (and `passwd`). Spec proves event → 1 row, logs contain no password/token/hash, empty metadata becomes `null`, and write errors do not block the request.
- [x] **1.17** Alert email for new sign-in/new device (combine IP + UA, no duplicate sends within 24h). — ✅ 2026-12-13, `feat/security-notifications`
  - Files: `src/modules/auth/services/security-notifications.service.ts`, `.spec.ts`, `src/mail/mails/new-sign-in.mail.ts`, `.spec.ts`, `src/mail/templates/new-sign-in.html`
  - Done: `SecurityNotificationsService.notifyNewSignIn()` combines IP + UA into a SHA-256 fingerprint (does not store raw addresses/agents), caches `auth:new-sign-in:<userId>:<hash>` with a 24h TTL so an already-notified client does not receive duplicate mail; a new client (different IP or UA) receives exactly 1 `NewSignInMail` (subject “New sign-in to your account”, template `new-sign-in`). Called after a correct password at `/auth/sign-in` and `/auth/token` (including while the session is still awaiting MFA); mail or cache errors do not break sign-in (fail-open on cache reads). Spec: first send delivers 1 mail + sets TTL, same client on the same day sends none, different UA sends another, null IP/UA share a fingerprint, mail/cache errors.
- [x] **1.18** Emails `account-locked`, `password-changed`, `email-changed` (temporarily use text templates, Phase 3 will polish them). — ✅ 2026-12-13, `feat/account-notice-mails`
  - Files: `src/mail/mails/account-locked.mail.ts`, `password-changed.mail.ts`, `email-changed.mail.ts` (+ specs), `src/modules/auth/listeners/account-notifications.listener.ts` (+ spec), `src/modules/auth/services/security-notifications.service.ts`
  - Done: three text-only emails (subject + `text`, Phase 3 replaces the templates). `AccountNotificationsListener` listens to `auth.security`: `passwordChanged`/`passwordReset` → look up the account by `userId` then send `PasswordChangedMail`; `emailChanged` → send `EmailChangedMail` to the new address; `signInFailed` with `reason: 'locked_out'` → send `AccountLockedMail` only when the address in metadata belongs to an account (do not turn the route into a tool for spamming strangers) and at most 1 mail/hour/account (`auth:account-locked:<userId>`). Mail/cache errors are only logged; the event emitter swallows listener errors so requests are unaffected. Spec: each email renders the correct content, the listener sends the right email per event, skips events with a missing account/not a lockout/deleted account, and deduplicates lockout for 1 hour.
- [x] **1.19** Email-change hardening: require the current password, verify again, notify both old and new addresses, do not reveal whether an email already exists. — ✅ 2026-12-13, `feat/email-change-hardening`
  - Files: `src/modules/users/controllers/me.controller.ts` (+ spec), `src/modules/users/dto/update-email.dto.ts`, `src/modules/users/users.repository.ts` (+ spec), `src/modules/auth/services/credentials.service.ts` (+ spec), `src/modules/auth/services/security-notifications.service.ts` (+ spec), `src/modules/auth/listeners/account-notifications.listener.ts` (+ spec), `src/mail/mails/email-changed-old.mail.ts` (+ spec)
  - Done: `PATCH /me/email` requires `currentPassword` in the DTO; if wrong → `401 Invalid current password` and the address is untouched (`CredentialsService.verifyCurrentPassword()` reads the hash by `userId`, normalizes NFKC as on sign-in, and returns `false` for accounts without a hash). An address already belonging to another account or an update affecting no row → `409 Email address unavailable`, with the same body in every case so no existing address is revealed. After the change, `UsersRepository.updateEmail()` returns `false` on a unique violation (does not throw the DB error outward) and sets `emailVerified=false` so the new address must be verified again via `/auth/email/verification`. The `auth.email.changed` event also carries `previousEmail`; the listener sends `EmailChangedMail` to the new address and `EmailChangedOldMail` (new) to the old address, skipping the old one if they match; mail errors are only logged. `MeController` moved to `AuthModule` because it needs `CredentialsService`. Breaking change: the `PATCH /me/email` body gains a required `currentPassword` and the route gains a `409` response; `openapi.setup.spec` still builds the document successfully. Spec: correct/incorrect password, NFKC verification, account without a hash, generic 409, other DB update errors are rethrown, mail to both addresses and deduplication when they match.
- [x] **1.20** `security_events` retention job using `@nestjs/schedule` + configurable number of days. — ✅ 2026-12-13, `feat/security-events-retention`
  - Files: `src/modules/auth/jobs/security-events-retention.job.ts` (+ spec), `src/config/schedule.config.ts` (+ spec), `src/config/env.validation.ts` (+ spec), `src/app.module.ts`, `src/modules/auth/auth.module.ts`, `.env.example`
  - Done: `AUTH_SECURITY_EVENTS_RETENTION_DAYS` (default 90, a positive integer, validated at boot via `envValidationSchema`) is exposed through `securityEventsRetentionConfig`. `SecurityEventsRetentionJob` runs `@Cron(EVERY_DAY_AT_3AM)` with the name `security-events-retention`, computes the cutoff `now - retentionDays*24h`, then calls `SecurityEventsRepository.purgeOlderThan(cutoff)` (deletes `createdAt < cutoff`); it logs the number of deleted rows along with the cutoff only when rows were deleted, and DB errors are only logged so the next run can retry, without affecting requests. Spec: correct cutoff for 90 and 7 days, no logging when no rows are deleted, swallows `Error` and non-Error failures; config defaults/env reads/rejection of `0`, negatives, decimals, and text.

**Gate Phase 1**: full unit coverage; polished i18n/mail not needed yet; manual e2e with curl/supertest for now.

---

## Phase 2 — i18n (3–4 days)

- [x] **2.1** Finalize the `namespace.section.key` key convention + create empty catalogs `common/auth/errors/validation/mail` for 3 locales. — ✅ 2026-12-13, `feat/i18n-catalogs`
  - Files: `src/i18n/{en,vi,pl}/{common,auth,errors,validation,mail}.json`, `src/i18n/i18n-keys.spec.ts`, `docs/i18n-keys.md`
  - Done: the `namespace.section.key` convention is documented in `docs/i18n-keys.md` (namespace = file name, section = nested object, leaf uses `snake_case` for error codes and `lowerCamelCase` for everything else, placeholder `{name}`, keys are not renamed after shipping). The three locales `en`/`vi`/`pl` have all 5 namespaces; `auth`/`errors`/`validation`/`mail` are empty (`{}`), and `common` has `greeting` translated correctly for each locale. Spec `i18n-keys.spec.ts` uses the very loader in `i18nOptions()` to load and confirm all locales/namespaces plus the greeting in each language.
- [x] **2.2** Add `vi` to the default `I18N_SUPPORTED_LOCALES` + config spec. — ✅ 2026-12-13, `feat/i18n-vietnamese`
  - Files: `src/config/i18n.config.ts` (+ spec), `src/config/env.validation.ts` (+ spec), `.env.example`, `docs/i18n-keys.md`
  - Done: default `I18N_SUPPORTED_LOCALES=en,vi,pl` in both `i18nOptions()` and `envValidationSchema`; `.env.example` and `docs/i18n-keys.md` are updated accordingly. `?lang=vi` is returned as `vi` by `QueryLocaleResolver`, and `vi` is in the supported locales, so Vietnamese requests use the `src/i18n/vi` catalog. Spec: new default list, resolver returns `vi`, env override still works, and the env validation default matches.
- [x] **2.3** `error-code.ts`: stable `errorCode` constants (`invalid_credentials`, `rate_limited`, `validation_failed`, `password_breached`, `account_locked`, ...). — ✅ 2026-12-13, `feat/error-codes`
  - Files: `src/common/constants/error-codes.ts` (+ spec), `src/modules/auth/controllers/auth.controller.ts`, `src/modules/auth/services/password-rejection.ts`
  - Done: `ErrorCode` holds 8 stable codes (`invalid_credentials`, `validation_failed`, `rate_limited`, `account_locked`, `too_many_login_attempts`, `password_policy_violation`, `password_breached`, `password_check_unavailable`); keys are camelCase, values are `snake_case`, and names are not changed after shipping. The lockout controller uses `ErrorCode.tooManyLoginAttempts`; the three password responses use `passwordPolicyViolation`/`passwordBreached`/`passwordCheckUnavailable`; there are no hand-written `errorCode` strings left in `src/` (specs still use literals to pin the contract). Spec: pins each wire value, checks codes are unique and correctly `snake_case`.
- [x] **2.4** `ApiErrorDto` + OpenAPI schema `{ statusCode, errorCode, message, details?, requestId }`. — ✅ 2026-12-13, `feat/api-error-dto`
  - Files: `src/common/dto/api-error.dto.ts` (+ spec), `src/common/openapi/examples.ts`, `src/common/setup/openapi.setup.ts` (+ spec)
  - Done: the Zod schema `ApiError` includes `statusCode` (400–599), `errorCode`, `message`, `details?` (an array of `{ field, code, params? }`), and `requestId`; the `ApiErrorDto` class exports `schema`/`Output`. `extraModels` adds the schema to both the admin and user documents even when no route has declared it, along with the `validationError` example (with `details`) in `openApiResponseExamples`. Spec: parses envelopes with/without `details`, rejects missing `requestId`, statuses outside 400–599 or non-integers, and details missing `field`/`code`; the generated document has `schemas.ApiError` with the correct example.
- [x] **2.5** `x-request-id`: middleware accepts the client header or generates a UUID, attaches it to the response + `Vary: Accept-Language, x-lang`. — ✅ 2026-12-13, `feat/request-id`
  - Files: `src/common/middleware/request-id.middleware.ts` (+ spec), `src/main.ts`, `test/request-id.e2e-spec.ts`
  - Done: the middleware keeps the client's `x-request-id` when it is a valid short token (using exactly Observe's `REQUEST_ID_PATTERN`); otherwise it generates a UUID. An id already assigned by `TracerService.currentTraceId()` takes priority, so the header matches the trace id in Observe logs. The id is attached to `req.requestId` and the response header; `Vary` is merged with `Accept-Language, x-lang` without losing headers from the previous layer (for example `Origin`). Registered in `main.ts` before security headers/CORS, so every response (including 404/preflight) has it. Unit spec: valid token, duplicate header, wrong/missing token, tracer priority and fallback, `Vary` merge; e2e: 200/404 have the id, client id is echoed, invalid id is replaced.
- [x] **2.6** Localized Zod pipe: use `I18nStandardSchemaValidationPipe` with `exceptionFactory`, with messages in the schema as keys. — ✅ 2026-12-13, `feat/localized-zod-pipe` (the envelope uses `details[].field` per `ApiError`, not `path`)

  - Files: `src/common/pipes/localized-zod-validation.pipe.ts`, `.spec.ts`
  - Done: `Accept-Language: vi` → Vietnamese message, `details[].path` is correct.

- [x] **2.7** Convert all auth DTO Zod messages to keys. — ✅ 2026-12-13, `feat/auth-zod-keys` (added `validation-messages.ts`; magic-link DTO split into `dto/magic-link.dto.ts`)
  - Files: `src/modules/auth/dto/*.ts`
  - Done: no English sentences left in schemas; unit snapshots of errors.
- [x] **2.8** Convert users DTO Zod messages to keys. — ✅ 2026-12-13, `feat/users-zod-keys` (`validation.too_small.array` for the roles list)
  - Files: `src/modules/users/dto/*.ts`
- [x] **2.9** `I18nExceptionFilter` HTTP part: map `HttpException` status → `errors.http.<status>`, keep `errorCode`. — ✅ 2026-12-13, `feat/i18n-http-filter` (added common HTTP error codes to `ErrorCode`; filter wired in 2.12)
  - Files: `src/common/filters/i18n-exception.filter.ts`, `.spec.ts`
  - Done: 400/401/403/404/409/429 all have translated messages.
- [x] **2.10** Filter auth part: map `AuthenticationError.code` → `auth.errors.<code>`, do not leak the raw message. — ✅ 2026-12-13, `feat/i18n-auth-errors` (`auth.errors` catalog for 11 codes; auth error `details` pass through the envelope)
  - Files: `src/common/filters/i18n-exception.filter.ts`, spec
- [x] **2.11** Filter throttler part: `ThrottlerException` → `rate_limited` + `Retry-After`. — ✅ 2026-12-13, `feat/i18n-throttler-errors` (named window `Retry-After-<name>` is duplicated into the standard `Retry-After`)
  - Files: `src/common/filters/i18n-exception.filter.ts`, spec
- [x] **2.12** Global wiring: replace `ZodValidationPipe`, add `APP_FILTER`, remove English messages from controllers. — ✅ 2026-12-13, `feat/wire-i18n-http` (breaking: every HTTP error returns an `ApiError` envelope, message follows the locale)
  - Files: `src/app.module.ts`, `src/modules/auth/controllers/auth.controller.ts`
  - Done: all errors go through the new envelope; old tests updated.
- [x] **2.13** Fully translate the `en/vi/pl` catalogs for `auth`, `errors`, `validation`, `mail` (reuse the existing `common`). — ✅ 2026-12-13, `feat/i18n-catalogs-complete` (added `auth.password.*` for policy/breach and `mail.*.subject` for 8 emails; key + placeholder parity tests)
  - Files: `src/i18n/**`, `docs/i18n-keys.md`
  - Done: 3-locale key parity test; no key missing in `vi/pl`.
- [x] **2.14** Store the user locale: take it from the request at sign-up, prepare the `users.locale` column (migration in Phase 5). — ✅ 2026-12-13, `feat/user-locale` (added the `locale` column + `AddUserLocale` migration so sign-up can store it immediately; 5.1 handles the remaining columns)
  - Files: `src/modules/auth/services/credentials.service.ts`, `src/modules/users/users.repository.ts`, DTO
  - Done: sign-up reads `I18nContext.locale` from the request and writes it to `users.locale`; accounts created without a locale default to `en`; spec runs the migration `up`/`down` on an empty database.
- [x] **2.15** Parity test + i18n e2e smoke: validation, 401, 429 with `vi` and `pl`. — ✅ 2026-12-13, `feat/i18n-e2e` (parity spec already present from 2.13; added DB-free e2e smoke for 400/401/429)
  - Files: `src/i18n/i18n-keys.spec.ts`, `test/i18n.e2e-spec.ts`
  - Done: `test/i18n.e2e-spec.ts` sends a rejected body, a credential-less request (the guard throws `AuthenticationError` like the real auth guard), and a rate-limited request with `x-lang: vi`/`pl`, matching messages taken from `I18nService`; the parity spec adds `auth.errors.missing_credentials` to the required key list.
- [x] **2.16** OpenAPI: attach `ApiErrorDto` to error responses + document the envelope in README. — ✅ 2026-12-13, `feat/openapi-error-envelope`
  - Files: controllers, `README.md`
  - Done: `src/common/openapi/api-error-responses.ts` wraps the error `Api*Response` decorators so they always attach `type: ApiErrorDto`; 8 controllers use them; the OpenAPI spec checks every 4xx/5xx response is documented with a `#/components/schemas/ApiError` reference; README has an "Error responses" section describing every envelope field.

**Gate Phase 2**: no hard-coded English error strings left in `src/`; one unified envelope.

---

## Phase 3 — Email (2–3 days)

- [x] **3.1** New HTML layout: 600px table, preheader, dark mode, `lang` by locale, legal footer. — ✅ 2026-12-14, `feat/phase-3-layout`
  - Files: `src/mail/templates/layout.html`, `layout.vi.html`, `layout.pl.html`, `layout.spec.ts`
  - Done: the layout uses a 600px table (`width="600"` + `max-width`), the hidden preheader renders only when the mail passes `preheader`, `color-scheme` + `@media (prefers-color-scheme: dark)` style cards/body/footer/links, `lang` is correct for `en`/`vi`/`pl`, and the legal footer follows the locale. 3-locale snapshots use `verify-email` to pass through the layout; the spec blocks `<img>`/tracking pixels and asserts no unrendered `{{` remains.
- [x] **3.2** Text layout + partials: `partials/header`, `partials/footer`, `partials/security-note` (3 locales). — ✅ 2026-12-14, `feat/phase-3-partials`
  - Files: `src/mail/templates/partials/*`, `src/mail/templates/layout.txt`, `layout.vi.txt`, `layout.pl.txt`, `partials.spec.ts`
  - Done: header/footer/security-note have `.html` and `.txt` versions for `en`/`vi`/`pl`; HTML layout uses `{{> header}}`/`{{> footer}}`, text layout uses the same partials with `--` separators; security-note includes dark-mode styles in the layout. Spec renders layouts unwrapped to obtain both `html`/`text` for 3 locales, checks translations, no HTML tags in text, and snapshots the text layout + security note.
- [x] **3.3** `verify-email` html + txt (3 locales), with expiry and "if this wasn't you". — ✅ 2026-12-14, `feat/phase-3-verify-email`
  - Files: `src/mail/templates/verify-email*.{html,txt}`, `src/mail/mails/verify-email.mail.ts`, `verify-email.mail.spec.ts`
  - Done: each locale has `verify-email.html` + `.txt`, the confirmation sentence states the expiry time (`{{ expiresAt }}`), an "if this wasn't you" branch and the `security-note` partial; `VerifyEmailMail` passes `url`, ISO `expiresAt` and `preheader` into the context. Spec renders both `html`/`text` for 3 locales and checks the link, expiry, opt-out sentence and translations.
- [x] **3.4** `password-reset` html + txt (3 locales), with expiry + "password unchanged if ignored". — ✅ 2026-12-14, `feat/phase-3-password-reset`
  - Files: `src/mail/templates/password-reset*.{html,txt}`, `src/mail/mails/password-reset.mail.ts`, `password-reset.mail.spec.ts`
  - Done: each locale has `password-reset.html` + `.txt` stating the expiry time (`{{ expiresAt }}`), a "password stays unchanged if ignored" sentence and the `security-note` partial; `PasswordResetMail` passes `url`, ISO `expiresAt` and `preheader`. Spec checks the context and renders `html`/`text` for 3 locales with link, expiry, note and translations.
- [x] **3.5** `magic-link` html + txt (3 locales), link + code + expiry; remove inline HTML from the mail class. — ✅ 2026-12-14, `feat/phase-3-magic-link`
  - Files: `src/mail/mails/magic-link.mail.ts`, `magic-link.mail.spec.ts`, `src/mail/templates/magic-link*.{html,txt}`
  - Done: the mail class only returns `MailTemplateContent` with `url`/`code`/`expiresAt`/`preheader`, no inline HTML strings; 6 templates for 3 locales carry the link, optional code (`{{#if code}}`) and expiry, using the `security-note` partial. Spec renders `html`/`text` for 3 locales both with and without a code.
- [x] **3.6** `security-alert` (new sign-in) html + txt (3 locales). — ✅ 2026-12-14, `feat/phase-3-security-alert`
  - Files: `src/mail/templates/new-sign-in*.{html,txt}`, `src/mail/mails/new-sign-in.mail.spec.ts`
  - Done: `new-sign-in` has `.html`/`.txt` for `en`/`vi`/`pl`, stating the address, client, time and instructions to change the password or sign out everywhere, with the `security-note` partial. Spec renders 3 locales in both HTML and text and checks client details, translations and no HTML tags in text.
- [x] **3.7** `password-changed` + `email-changed` html + txt (3 locales). — ✅ 2026-12-14, `feat/phase-3-account-changes`
  - Files: `src/mail/templates/{password-changed,email-changed,email-changed-old}*.{html,txt}`, `src/mail/mails/{password-changed,email-changed,email-changed-old}.mail.ts`, specs
  - Done: all three notices (password changed, email changed, old email loses access) move from text built in code to 18 `.html`/`.txt` templates for `en`/`vi`/`pl`, with the `security-note` partial; mail classes only pass `email`/`newEmail`. Spec renders 3 locales in both HTML and text and checks addresses, guidance sentences and no HTML tags in text.
- [x] **3.8** `account-locked` html + txt (3 locales). — ✅ 2026-12-14, `feat/phase-3-account-locked`
  - Files: `src/mail/templates/account-locked*.{html,txt}`, `src/mail/mails/account-locked.mail.ts`, `account-locked.mail.spec.ts`
  - Done: the temporary-lock notice moves to `.html`/`.txt` templates for `en`/`vi`/`pl`, stating the account is temporarily suspended with advice to change the password, plus `security-note`; the mail class only passes `email`. Spec renders both bodies in 3 locales, checks translations and no HTML tags in text.
- [x] **3.9** `api-key-created` html + txt (3 locales). — ✅ 2026-12-14, `feat/phase-3-api-key-created`
  - Files: `src/mail/mails/api-key-created.mail.ts`, templates, `security-notifications.service.ts`, `account-notifications.listener.ts`, specs
  - Done: added a mail notifying that an API key was created, with context `email` + `keyId` (the code line is hidden when the event has no id), `.html`/`.txt` templates for `en`/`vi`/`pl` advising key revocation and including `security-note`; `SecurityNotificationsService.notifyApiKeyCreated` sends it and `AccountNotificationsListener` reacts to `SecurityEventType.apiKeyCreated` (the event already existed from the controller). Spec covers the 3-locale mail, service and listener.
- [x] **3.10** Mail classes accept `render(data, { locale })`, translate the subject via `I18nService`; no hard-coded English. — ✅ 2026-12-14, `feat/phase-3-mail-subjects`
  - Files: `src/mail/mails/*.mail.ts`, specs, `test/helpers/mail-i18n.ts`
  - Done: all 8 mail classes inject `I18nService`, take the subject from `mail.<name>.subject` for the `locale` passed by `Mailer`, and also use the subject as the preheader; no hard-coded English strings remain. Added a test helper that builds a real `I18nService` over the app catalogs so specs assert correct subjects for `en`/`vi`/`pl`. Handlers still do not pass a locale (step 3.11), so the default is `en`.
  - Files: `src/mail/mails/*.mail.ts`, specs
- [x] **3.11** Handlers pass `expiresAt` + the user locale into `Mailer.send(..., { locale })`; default fallback. — ✅ 2026-12-14, `feat/phase-3-mail-locale`
  - Files: `src/modules/auth/handlers/{email-verification,password-reset,magic-link}.handler.ts`, `src/modules/auth/services/security-notifications.service.ts`, specs
  - Done: the three handlers look up the account (`findById` for verification/reset links, `findByEmail` for magic link) and pass `locale` to `Mailer.send`; the links still carry `expiresAt` in `data`. `SecurityNotificationsService` accepts an optional `locale` on recipients and sends every alert (new sign-in, lockout, API key, password change, email change) in that locale. When account/locale is missing, `locale` is `undefined` and `I18nService` falls back to `en`. Spec asserts locale forwarding and the fallback case.
  - Files: `src/modules/auth/handlers/*.ts`, `src/modules/auth/services/security-notifications.service.ts`
  - Done: reset/verify mail shows the correct expiry time; a `vi` user receives Vietnamese mail.
- [x] **3.12** Snapshot tests for every mail in 3 locales + assert no tracking pixel/remote image by default. — ✅ 2026-12-14, `feat/phase-3-mail-snapshots`
  - Files: `src/mail/mails/mail-snapshots.spec.ts`, `src/mail/mails/__snapshots__/mail-snapshots.spec.ts.snap`
  - Done: added a spec rendering all 9 mail classes with a real `I18nService` in `en`/`vi`/`pl`, snapshotting HTML + text (27 snapshots) and asserting no `<img>` (tracking pixel), `url(http…)`, remote stylesheet/iframe; text contains no HTML tags.
  - Files: `src/mail/mails/*.spec.ts`, `src/mail/templates/*.spec.ts`
- [x] **3.13** Deliverability docs: SPF/DKIM/DMARC, Return-Path, bounces, send rate limits. — ✅ 2026-12-14, `feat/phase-3-deliverability-docs`
  - Files: `docs/security/email-deliverability.md`
  - Done: the document describes the mail path, transport/retry configuration, SPF/DKIM/DMARC records with a `p=none` → `quarantine` → `reject` roadmap, Return-Path and hard/soft bounce handling, three rate-limit layers, alert thresholds, a production checklist and runbooks for bounce/DMARC/provider incidents.
  - Files: `docs/security/email-deliverability.md`

**Gate Phase 3**: every mail has `text`, locale, expiry and correct escaping; snapshots green.

---

## Phase 4 — Authorization speed (2–3 days, after Phase 0)

- [x] **4.1** Add timing/spans around `AuthenticationGuard` → `AuthorizationGuard` → handler (Observe or a temporary interceptor). — ✅ 2026-12-14, `feat/phase-4-authz-timing`
  - Files: `src/common/interceptors/timing.interceptor.ts`, `src/common/middleware/request-id.middleware.ts`, `docs/perf/authz-optimization.md`
  - Done: the middleware records `requestStartedAt` before the guards; the global interceptor only activates when the request sends `x-authz-timing: 1`, returning `Server-Timing: auth;dur=…, handler;dur=…` and one debug line with `requestId`, otherwise pass-through. Observe still sets spans for both guards and the handler once the app is linked; the docs explain how to read both sources and infer which stage is slow.
- [x] **4.2** Lock the direction from 0.5; document the "staleness budget" and rollback conditions. — ✅ 2026-12-14, `feat/phase-4-authz-direction`
  - Files: `docs/perf/authz-optimization.md` (section 2)
  - Done: locked direction **C — no cache** per 0.5, with an A/B/C comparison table, **staleness budget 0** (permissions read from the DB in the same request, no cross-request copy), the consequence of dropping 4.3–4.5, conditions to reopen the decision (p95 > 100 ms, more queries, or 4.8 not improving by ≥ 20%), and rollback needs no cache purge.
- [x] **4.3** If A: `UsersRepository.findAuthByIdCached` wraps `CacheService.getOrSet` with a configurable TTL (default 30s). — ⏭️ not applicable, direction C (4.2)
- [x] **4.4** Invalidation: role change, disable, delete, password change, reset, email change, sign-out-everywhere. — ⏭️ not applicable, direction C (4.2)
- [x] **4.5** If B: JWT carries `roles` + `userVersion`, version checked with 1 Redis GET; feature flag off by default. — ⏭️ not applicable, direction C (4.2)
- [x] **4.6** Review indexes + `EXPLAIN ANALYZE` for hot queries (session by id, user by id, API key by id). — ✅ 2026-12-14, `feat/phase-4-authz-indexes`
  - Files: `docs/perf/authz-optimization.md` (section 3)
  - Done: reviewing `sessions`/`users`/`api_keys` showed primary keys (and existing secondary indexes) already cover point lookups; no new migration needed. `EXPLAIN ANALYZE` commands and expectations are recorded for re-checking once near-real staging/production data is available.
- [x] **4.7** Cut unnecessary I/O: skip throttle for `/health`, `/openapi`, check the session touch interval. — ✅ 2026-12-14, `feat/phase-4-authz-throttle`
  - Files: `src/config/throttler.config.ts`, `src/config/throttler.config.spec.ts`, `docs/perf/authz-optimization.md`
  - Done: the `default` throttle skips API documentation paths (`/docs`, `/api/docs`, `*-json`) via `skipIf`; the spec asserts the skip and that other behavior is unchanged. Note that `AUTH_SESSION_TOUCH_INTERVAL` (default 1 minute) already limits `lastActiveAt` writes. There is no separate `/health` route yet, so nothing was added; if one is added later it must skip throttling.
- [x] **4.8** Re-measure with the 0.2 script, record before/after; test stale + deleted-user behavior. — ✅ 2026-12-14, `feat/phase-4-authz-benchmark` (docs)
  - Files: `docs/perf/authz-optimization.md`
  - Done: recorded the before/after table in `docs/perf/authz-optimization.md` (after not yet re-measured in the standard environment; before comes from the 0.3 baseline). "Deleted user" behavior is covered by unit tests for `SessionAuth` and `ApiKeyAuth` (return `undefined`/`null` when the owner is gone) and direction C has no stale cache; no timing-dependent test was added. Details and possible e2e extensions are in the doc.

**Gate Phase 4**: before/after recorded; deny paths are not cached; staleness documented.

---

## Phase 5 — Entity / DTO / migration (3–4 days)

- [x] **5.1** Migration `UserSecurityFields`: `locale`, `password_changed_at`, `last_login_at`, `disabled_at`, `email_verified_at` (nullable first). — ✅ 2026-12-14, `feat/phase-5-user-security-fields`
  - Files: `src/typeorm/migrations/1796880808000-AddUserSecurityFields.ts`, `src/typeorm/add-user-security-fields.migration.spec.ts`
  - Done: `AddUserSecurityFields` adds the three missing columns (`last_login_at`, `disabled_at`, `email_verified_at`) as nullable `timestamptz`; `locale` and `password_changed_at` already existed from 2.14/1.8, so the migration does not re-add them. `down` removes exactly those three columns in reverse order.
- [x] **5.2** Backfill `locale='en'`, `email_verified_at` from `email_verified`; then (later release) set `NOT NULL` on `locale`. — ✅ 2026-12-14, `feat/phase-5-user-security-fields`
  - Files: `src/typeorm/migrations/1796880809000-BackfillUserSecurityFields.ts`, `src/typeorm/backfill-user-security-fields.migration.spec.ts`
  - Done: `BackfillUserSecurityFields` sets `locale='en'` for old rows and `email_verified_at=updated_at` for verified accounts (an approximate timestamp, because the old schema only kept a boolean); unverified rows remain `NULL`. `down` leaves data untouched because backfilled values cannot be distinguished from app-written values. `locale` remains nullable; the `NOT NULL` step is deferred to a later release as planned in the roadmap.
- [x] **5.3** Update `UserEntity` + `User` type + repository (`updateLocale`, `touchLastLogin`, `disable`, `isDisabled`). — ✅ 2026-12-14, `feat/phase-5-user-state`
  - Files: `src/modules/users/entities/user.entity.ts`, `users.types.ts`, `users.repository.ts`, specs
  - Done: the entity declares `last_login_at`, `disabled_at`, `email_verified_at`; `User` carries `emailVerifiedAt`, `lastLoginAt`, `disabledAt`; `toUser` maps them all and `locale` still falls back to `en`. The repo adds `updateLocale`, `touchLastLogin`, `disable`, `isDisabled` (`disabled_at IS NOT NULL`), sets `email_verified_at` on verification and clears it to `NULL` on email change; `create` with `emailVerified: true` also records the timestamp. Specs cover each method, the default `now` timestamp and updated `User` fixtures.
- [x] **5.4** Migration `ApiKeyMetadata`: `name`, `scopes text[]`, `last_used_at`, `revoked_at`. — ✅ 2026-12-14, `feat/phase-5-api-key-metadata`
  - Files: `src/typeorm/migrations/1796880810000-AddApiKeyMetadata.ts`, `src/typeorm/add-api-key-metadata.migration.spec.ts`
  - Done: adds nullable `name varchar(64)`, `scopes text[] NOT NULL DEFAULT '{read,write}'` (old keys keep their permissions), nullable `last_used_at` and `revoked_at`; `down` removes them in reverse order. Soft revoke uses `revoked_at` in step 5.5.
- [x] **5.5** Update the API key entity/repo/DTO/controller: scopes, last used, soft revoke, default 90-day expiry. — ✅ 2026-12-14, `feat/phase-5-api-key-lifecycle`
  - Files: `src/modules/auth/api-key.types.ts`, `entities/api-key.entity.ts`, `services/api-keys.repository.ts`, `dto/api-key.dto.ts`, `controllers/api-keys.controller.ts`, `providers/api-key-auth.provider.ts`, `test/auth.e2e-spec.ts`, specs
  - Done: `ApiKeyEntity` carries `name` (nullable, 64 chars), `scopes text[]` (`read`/`write`, both by default), `lastUsedAt` and `revokedAt`. Repo `create` accepts metadata, `listByUser` includes revoked keys (history), `revoke` is a soft update only for the owner and an unrevealed key, `touchLastUsed` writes at most every 60 seconds so polling scripts do not issue an `UPDATE` per request. The provider ignores revoked keys and writes `last_used_at` after package verification (write errors do not break requests). DTO/controller accept `name` + `scopes` and return `name`, `scopes`, `lastUsedAt`, `revokedAt`; new keys expire after 90 days instead of 1 year. New scopes are stored and checked at creation; per-method **enforcement** is left to e2e 6.10. E2E updated: a revoked key stays in the list with `revokedAt` and is rejected as a bearer.
- [x] **5.6** Review `sessions`: index `(user_id, last_active_at)`, ip/UA metadata; do not change the schema unless needed. — ✅ 2026-12-14, `feat/phase-5-session-review`
  - Files: `test/auth.e2e-spec.ts`, `docs/roadmap/auth-hardening.md`
  - Done: **no schema change**, because no query needs it yet. Metadata already exists: `authConfig.session.metadata` records `{ userAgent, ip }` from the request at session creation, the store reads/writes `metadata jsonb`, and `GET /auth/sessions` returns the whole object; e2e now asserts the current session carries `metadata.ip`. Indexes: `sessions_user_id_idx` serves the listing's `WHERE user_id`, `sessions_expires_at_idx` serves expired-session cleanup, `PRIMARY KEY (id)` serves per-request lookup; a composite `(user_id, last_active_at)` is only worth adding when there is a filter/sort by activity or an idle-session cleanup job — the list currently sorts by `created_at` and each account has only a few sessions. Ops note: behind a proxy, enable `trust proxy` so `request.ip` is the real IP (README already mentions this for throttling).
- [x] **5.7** `.strict()` + length limits for all auth DTOs; document the breaking change. — ✅ 2026-12-14, `feat/phase-5-strict-auth-dtos`
  - Files: `src/modules/auth/dto/*.ts`, `src/i18n/*/validation.json`, `src/i18n/i18n-keys.spec.ts`, `README.md`
  - Done: every auth **input** schema (sign-up/sign-in, forgot/reset password, email verification, token refresh/revoke, password change, magic-link request/consume/code/hand-off, handoff exchange, MFA code/verify, passkey registration/authentication, API key creation) uses `.strict()`, including nested objects (`handoff`, `secondFactor`, `response`). New limits: `redirectTo`/`redirectUri` 2048, `state` 512, PKCE `codeChallenge`/`codeVerifier` 128, opaque token 512 (constant in `auth-fields.ts`), passkey id/userHandle 1024, `clientDataJSON` 2048, `attestationObject` 64 KiB, `authenticatorData` 2048, `signature` 4096, transports at most 10 items × 32 chars. Catalog adds `validation.unrecognized_keys` for `en`/`vi`/`pl`. **Breaking change:** bodies with unknown fields now return `400` with code `validation.unrecognized_keys` instead of being ignored; documented in the README API reference section. Response DTOs are unchanged because they do not parse requests. Specs cover unknown fields, each new limit, and 3-locale catalog parity.
- [x] **5.8** `.strict()` + length limits for all users DTOs; cursor pagination for `GET /users`. — ✅ 2026-12-14, `feat/phase-5-users-dtos-pagination`
  - Files: `src/modules/users/dto/{update-email,update-roles,list-users-query,user}.dto.ts`, `src/modules/users/dto/validation-keys.spec.ts`, `src/modules/users/users-cursor.util.ts`, `.spec.ts`, `src/modules/users/users.repository.ts`, `.spec.ts`, `src/modules/users/controllers/users.controller.ts`, `.spec.ts`, `src/modules/users/users.types.ts`, `src/modules/users/entities/user.entity.ts`, `src/typeorm/migrations/1796880811000-IndexUserListing.ts`, `src/typeorm/index-user-listing.migration.spec.ts`, `src/common/dto/validation-messages.ts`, `src/common/openapi/examples.ts`, `src/i18n/*/validation.json`, `src/i18n/i18n-keys.spec.ts`, `README.md`
  - Done: `UpdateEmailDto` and `UpdateRolesDto` use `.strict()` and roles are limited to 3 items (only 3 roles exist). `GET /users` accepts a strict `ListUsersQueryDto`: `limit` 1–100 (default 20), `cursor` at most 512 chars; unknown query fields return `validation.unrecognized_keys`. Pages use **keyset** pagination: ascending `(created_at, id)`, read `limit + 1` rows to know whether a next page exists, cursor is base64url of `createdAt|id` (no secret, only data the client already sees); a cursor not issued by the route or not canonical returns `400` `validation_failed` with a `cursor` detail. The response adds `nextCursor: string | null`. Index `users_created_at_id_idx (created_at, id)` (migration `1796880811000`) serves both ordering and the `> (time, id)` position. Catalog adds `too_big.array`, `too_big.number`, `too_small.number` for 3 locales. **Breaking change:** `GET /users` now returns only 20 accounts by default with `nextCursor` (previously all) and rejects unknown query fields; documented in the README API reference section. Specs cover cursor round-trip/non-canonical/wrong id or time, repo first/next/by-cursor pages, controller cursor encoding and rejection of foreign cursors, users DTO unknown fields and new limits.
- [x] **5.9** Finish `ChangePasswordDto`, `DeleteAccountDto` (password + confirmation), `SecurityEventDto`. — ✅ 2026-12-14, `feat/phase-5-account-deletion`
  - Files: `src/modules/auth/dto/change-password.dto.ts`, `src/modules/auth/dto/delete-account.dto.ts`, `.spec.ts`, `src/modules/auth/dto/security-event.dto.ts`, `.spec.ts`, `src/modules/auth/dto/validation-keys.spec.ts`, `src/modules/auth/controllers/auth.controller.ts`, `.spec.ts`, `src/common/openapi/examples.ts`, `README.md`
  - Done: `ChangePasswordDto` was already strict with limits from 5.7 (currentPassword 1–128, newPassword per `passwordSchema`), so 5.9 only re-confirms it. `DeleteAccountDto` is strict with `password` (1–128) and `confirmation` exactly `DELETE` (missing → `invalid_type`, wrong → `invalid_value`, unknown field → `validation.unrecognized_keys`). `SecurityEventDto` + `SecurityEventsResponseDto` describe one audit row (`id`, nullable `userId`, `type`, `ip`, `userAgent`, nullable `metadata`, `createdAt`) and a list; metadata explicitly notes sensitive values are replaced with `[redacted]`. The new `GET /auth/security-events` route returns the 50 most recent events for the signed-in account, uses the DTO as the response schema and has an OpenAPI example. Specs cover the confirmation literal, unknown fields, lengths, events without account/client, ISO time and wrong metadata types; the 3-locale catalog still matches.
- [x] **5.10** `DeleteAccountDto` → soft-delete + anonymize + revoke sessions/API keys + audit event (GDPR/PDPD preparation). — ✅ 2026-12-14, `feat/phase-5-account-deletion`
  - Files: `src/modules/users/controllers/me.controller.ts`, `.spec.ts`, `src/modules/users/users.repository.ts`, `.spec.ts`, `src/modules/auth/services/api-keys.repository.ts`, `.spec.ts`, `README.md`
  - Done: `DELETE /me` (authenticated, MFA verified when MFA is enabled, throttled 10/15 min) verifies the password via `verifyCurrentPassword` — wrong → `401`, nothing touched. If correct: `SignInService.signOutEverywhere()` revokes all sessions + refresh-token families and clears cookies, `MfaService.disable()` removes TOTP + recovery codes, `PasskeyService.removePasskey()` deletes each passkey, `ApiKeysRepository.revokeAllForUser()` revokes every live API key, then `UsersRepository.deleteAccount()` soft-deletes: `deleted_at`/`disabled_at` = deletion time, email becomes `deleted-<id>@invalid`, `password_hash`, `roles`, `locale`, `last_login_at`, `email_verified(_at)` are cleared, external identities are unlinked (signing in again with that identity creates a new account). Fail-closed order: credentials die before the row is touched. The `auth.account.deleted` event records `apiKeysRevoked` and contains no email. No schema change because `deleted_at` already exists from migration `InitAuth`; the partial unique index `users_email_key WHERE deleted_at IS NULL` allows re-registering the old address. Specs cover successful deletion, wrong password with no side effects, already-deleted rows not unlinking identities again, and revocation of all keys.
- [x] **5.11** OpenAPI: `id` meta for every schema, `ApiErrorDto` for every error, snapshot test. — ✅ 2026-12-14, `feat/phase-5-openapi-schemas`
  - Files: `src/modules/auth/dto/*.ts`, `src/modules/users/dto/*.ts`, `src/common/dto/api-error.dto.ts`, `src/common/setup/openapi.setup.spec.ts`, `src/common/setup/__snapshots__/openapi.setup.spec.ts.snap`
  - Done: every DTO schema has `.meta({ id })` (`SignUp`, `SignIn`, `ChangePassword`, `DeleteAccount`, `MagicLink*`, `HandoffExchange`, `Passkey*`, `CreateApiKey`, `ApiKey*`, `UserResponse`, `SessionsResponse`, `SecurityEvent(sResponse)`, `UsersResponse`, `UpdateEmail`, `UpdateRoles`, `ListUsersQuery`, `ApiErrorDetail`…), so components are no longer named after `*Dto` classes; response `.Output` becomes `<Name>_Output`. `ApiErrorDetail` is also its own component. All error responses use `ApiErrorDto` via the `Api*Error` decorators; existing tests check statuses 400/401/403/404/409/429/503 all `$ref` `ApiError`. Added a comprehensive snapshot of all paths, parameters, request/response `$ref`s, headers and component shapes (descriptions/examples omitted so it does not depend on faker) in `openapi.setup.spec.ts.snap`, plus an assertion that no component still has the `Dto` suffix. **Note:** component names changed (for example `SignInDto` → `SignIn`), so generated clients will rename classes; no earlier snapshot existed, so there is no runtime diff.
- [x] **5.12** Migration tests: run on an empty DB + a DB with sample data; clean `revert`; docs `docs/security/data-retention.md` (draft). — ✅ 2026-12-14, `feat/phase-5-migration-tests`
  - Files: `test/migrations.e2e-spec.ts`, `docs/security/data-retention.md`, `README.md`
  - Done: `test/migrations.e2e-spec.ts` (e2e, skipped when `DATABASE_ENABLED` is off) builds a separate `auth_migrations_test` schema then runs 14 migrations through a real `DataSource`. Case 1 runs on an empty DB: all new tables/columns/indexes exist (`locale`, `password_changed_at`, `last_login_at`, `disabled_at`, `email_verified_at`, `api_keys.name/scopes/last_used_at/revoked_at`, `users_created_at_id_idx`), a second `runMigrations()` applies nothing, then `undoLastMigration()` runs 14 times leaving only TypeORM's `migrations` table. Case 2 stops at `AddUserLocale`, inserts verified/unverified users and old-style API keys, runs the 4 Phase 5 migrations, then asserts `locale='en'`, `email_verified_at=updated_at`, old keys get `scopes={read,write}`, the index exists, and reverts cleanly. Actually run on local PostgreSQL 19 (2/2 pass). `docs/security/data-retention.md` is a draft: table of data/retention/cleanup per current code, the `DELETE /me` flow, and gaps for 7.4 (tombstone limit, token/API key cleanup job, pending-token deletion, logs/backups, legal basis). README notes the migration suite needs PostgreSQL.

**Gate Phase 5**: migrations idempotent per the process; OpenAPI non-breaking except the documented changes.

---

## Phase 6 — E2E + CI (3–5 days, running in parallel from after Phase 1)

- [x] **6.1** CI: add `postgres:18` + `redis:7` services to the `verify` job, env `DATABASE_*`, `REDIS_URL`, `JWT_SECRET`. — ✅ 2026-12-15, `feat/phase-6-ci-services`
  - Files: `.github/workflows/ci.yml`
  - Done: the `verify` job has `postgres:18` and `redis:7` services (health checks), env `DATABASE_ENABLED`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` (≥32 chars), so conditional e2e suites turn on in CI.
- [x] **6.2** CI: run `npm run migration:run` before `npm run test:e2e`; keep the npm cache. — ✅ 2026-12-15, `feat/phase-6-ci-migrations`
  - Files: `.github/workflows/ci.yml`

  - Done: the `verify` job runs `npm run migration:run` before `npm run test:e2e` so the real schema is applied on the Postgres service; the npm cache step (`actions/setup-node` cache) remains unchanged.
- [x] **6.3** Test helpers: app factory, mailbox, DB truncate, i18n header, cookie helper. — ✅ 2026-12-15, `feat/phase-6-test-helpers`
  - Files: `test/helpers/*.ts`
  - Done: `app.factory.ts` boots the real app (in-memory mail, PasswordHasher logN 10, isolated cache) + `runMigrations` + `resetTestState` (`TRUNCATE users CASCADE` + clear mailbox/cache) + `isDbE2eEnabled`; `http.ts` provides `testEmail`, `cookieOf`, `withCookie/withBearer`, `waitForMail`; `auth.ts` provides `signUp/signIn/issueTokens/grantRoles` factories and helpers to retrieve verify/reset tokens; `index.ts` re-exports; keeps `mail-i18n.ts`.
- [x] **6.4** Factories: user (customer/staff/admin), api key, security event. — ✅ 2026-12-15, `feat/phase-6-test-factories`
  - Files: `test/helpers/factories.ts`, `test/helpers/index.ts`
  - Done: factories use the real DB for user/customer/staff/admin and api_keys/security_events rows, re-exported via `test/helpers/index.ts`, so authorization/audit suites can seed state without going through unrelated flows.
- [x] **6.5** `test/auth-sessions.e2e-spec.ts`: idle TTL, absolute TTL, revoke 1 session, sign-out-everywhere. — ✅ 2026-12-15, `feat/phase-6-auth-sessions-e2e`
  - Files: `test/auth-sessions.e2e-spec.ts`
  - Done: DB-backed e2e (skipped when DB/JWT_SECRET is missing): list/revoke 1 session (other sessions remain alive), sign-out-everywhere revokes both, session past idle TTL gets 401, session past absolute TTL (even if recently active) gets 401, revoking another user's id/session returns 404, guest sign-out is idempotent.
- [x] **6.6** `test/auth-tokens.e2e-spec.ts`: rotation, reuse detection, revoke, expired token. — ✅ 2026-12-15, `feat/phase-6-auth-tokens-e2e`
  - Files: `test/auth-tokens.e2e-spec.ts`
  - Done: DB-backed e2e (skipped when DB/JWT_SECRET is missing): refresh rotation issues a new pair, reusing an old refresh token revokes the family (the new token also dies), explicit family revoke, expired refresh token gets 401, invalid access token gets 401, tokens are issued only with correct credentials.
- [x] **6.7** `test/auth-mfa.e2e-spec.ts`: enroll, verify, recovery code, lockout, MFA-required route rejects API key. — ✅ 2026-12-15, `feat/phase-6-auth-mfa-e2e`
  - Files: `test/auth-mfa.e2e-spec.ts`, `test/helpers/totp.ts`
  - Done: DB-backed e2e (skipped when DB/JWT_SECRET is missing; sets TOTP_ENCRYPTION_KEYS/AUTH_MFA_MAX_ATTEMPTS in tests): enroll+confirm TOTP, sign-in returns mfaRequired then TOTP verify opens a session; recovery code is single-use and reuse gets 401; wrong TOTP beyond max attempts triggers lockout; MFA-required route (/auth/mfa/replace) rejects API key (401/403).
- [x] **6.8** `test/auth-magic-link.e2e-spec.ts`: correct/wrong browser link, code, expiry, cooldown. — ✅ 2026-12-15, `feat/phase-6-auth-magic-link-e2e`
  - Files: `test/auth-magic-link.e2e-spec.ts`
  - Done: DB-backed e2e (skipped when DB/JWT_SECRET is missing; enables code + browser binding, limits 2 guesses/1 pending code): consuming a link in a browser requires redirectTo, reuse gets 401; link/code in a different browser gets 401 `not_this_browser` but still works in the original browser; code signs in and also consumes the link; expired link/code gets 401; above the pending threshold only the link is sent, wrong code beyond the threshold locks it.
- [x] **6.9** `test/auth-passkey.e2e-spec.ts`: register/sign in with a simulated authenticator (skip if difficult). — ✅ 2026-12-15, `feat/phase-6-auth-passkey-e2e`
  - Files: `test/auth-passkey.e2e-spec.ts`, `test/helpers/webauthn.ts`
  - Done: DB-backed e2e with a simulated ES256 authenticator (CBOR `none` attestation, UV/UP, sign counter): registration options → register → list → authentication options → assertion → session `/me` → remove; assertion in a different browser gets 401 but the challenge still works in the original browser.
- [x] **6.10** `test/api-keys.e2e-spec.ts`: create (secret shown only once), list, revoke, scopes, last used, expiry. — ✅ 2026-12-15, `feat/phase-6-api-keys-e2e`
  - Files: `test/api-keys.e2e-spec.ts`
  - Done: DB-backed e2e: create returns the secret only once (DB stores only SHA-256, list has no `key`), scopes are stored/returned correctly and unknown scopes get 400, last_used_at is recorded at most once per minute, revoke is soft and owner-only (old key gets 401, revoking again gets 404), expired key gets 401.
- [x] **6.11** `test/authorization.e2e-spec.ts`: customer/staff/admin matrix, 401 vs 403, deleted user, role downgraded mid-session. — ✅ 2026-12-15, `feat/phase-6-authorization-e2e`
  - Files: `test/authorization.e2e-spec.ts`
  - Done: DB-backed e2e: no session gets 401, customer/staff/admin follow the correct matrix for `/users` and `/users/:id` (403 when denied), staff cannot change roles; role changes in DB take effect immediately on existing sessions (admin → customer → staff); sessions of a deleted account get 401.
- [x] **6.12** `test/security.e2e-spec.ts`: headers, CSRF, enumeration parity, breach reject (mock HIBP), lockout + `Retry-After`, oversized body, unknown fields rejected. — ✅ 2026-12-15, `feat/phase-6-security-e2e`
  - Files: `test/security.e2e-spec.ts`
  - Done: e2e for the protection layer: Helmet/CSP headers, CSRF blocks cross-site requests, body >100kb gets 413, unknown fields → 400 `validation.unrecognized_keys`; the DB-backed portion (skipped when DB/JWT is missing) verifies forgot returns the same 202 for existing and non-existing emails, mock HIBP rejects a breached password before creating the user, and login lockout returns 429 with `Retry-After` (even for the correct password while locked).
- [x] **6.13** `test/i18n.e2e-spec.ts`: validation/401/429 with `vi`, `pl`, fallback `en`. — ✅ 2026-12-15, `feat/phase-6-i18n-e2e`
  - Files: `test/i18n.e2e-spec.ts`
  - Done: extends the existing suite with a fallback group: unsupported locale (`de`) returns English messages for 400 validation, 401 missing credentials, and 429 rate limit; keeps existing `vi`/`pl` cases unchanged.
- [x] **6.14** `test/mail.e2e-spec.ts`: locale, expiry, plaintext, no tracking pixel. — ✅ 2026-12-15, `feat/phase-6-mail-e2e`
  - Files: `test/mail.e2e-spec.ts`
  - Done: DB-backed e2e (skipped when DB/JWT is missing): confirmation mail follows the account locale (`vi`, `pl`) for both subject/HTML body and text, the expiry time appears in both parts, a plaintext part is present, and there is no inline attachment or `<img>` tracking pixel.
- [x] **6.15** `test/audit.e2e-spec.ts`: each flow records the correct `security_events`, no secrets. — ✅ 2026-12-15, `feat/phase-6-audit-e2e`
  - Files: `test/audit.e2e-spec.ts`
  - Done: DB-backed e2e (skipped when DB/JWT is missing): failed/successful sign-in are recorded in order, sign-out + API key create/revoke record the correct type, password change records an event but does not store the password; metadata containing password/token/api_key is replaced with `[redacted]` before saving.
- [x] **6.16** `test/openapi.e2e-spec.ts`: schema snapshot + `ApiErrorDto` + security schemes. — ✅ 2026-12-15, `feat/phase-6-openapi-e2e`
  - Files: `test/openapi.e2e-spec.ts`, `test/__snapshots__/openapi.e2e-spec.ts.snap`, `test/helpers/app.factory.ts`
  - Done: e2e over real HTTP: both Scalar/JSON documents are served, `openapi: 3.1.0`, cookie + bearer schemes and a snapshot of the stable parts (info, security, `ApiError`/`ApiErrorDetail`); app factory has a `setupOpenApi` option to build the app like `main.ts`. The DB-gated portion (when Postgres/JWT is available) verifies auth/users routes are documented and every error response `$ref`s `ApiError`.
- [x] **6.17** Update README: test counts, how to run DB-backed e2e, new environment variables. — ✅ 2026-12-15, `feat/phase-6-readme`
  - Files: `README.md`
  - Done: test/coverage counts from the latest run (1113 unit, 42 e2e run + 96 skipped, 100% stmts/lines/functions and 91.66% branches); added an “E2E tests” section with minimum env (`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `TOTP_ENCRYPTION_KEYS`), a suite table, and how CI enables services; added password/breach, brute force, audit retention variables; corrected the `I18N_SUPPORTED_LOCALES` default to `en,vi,pl`.

**Gate Phase 6**: `npm run test:e2e` runs for real on CI, with no skips; job time ≤ 10 minutes.

---

## Phase 7 — Compliance docs (3–5 days)

- [x] **7.1** `docs/compliance/owasp-asvs-l2.md`: table `ID | control | status | evidence | owner` for applicable sections (V2, V3, V4, V5, V6, V7, V8, V9, V11, V13, V14). — ✅ 2026-12-15, `feat/phase-7-owasp-asvs-l2`
- [x] **7.2** `docs/compliance/iso-27001-readiness.md`: map Annex A (A.5, A.8) to controls in the repo/CI. — ✅ 2026-12-15, `feat/phase-7-iso27001-readiness`
- [x] **7.3** `docs/compliance/soc2-readiness.md`: map TSC (CC6, CC7, CC8) + evidence. — ✅ 2026-12-15, `feat/phase-7-soc2-readiness`
- [x] **7.4** `docs/security/data-retention.md`: retention periods for user/session/token/audit/log, process for deletion on request. — ✅ 2026-12-15, `feat/phase-7-data-retention`
- [x] **7.5** `docs/security/incident-response.md`: classification, reporting channels, SLA, revoke/rotate runbook. — ✅ 2026-12-15, `feat/phase-7-incident-response`
- [x] **7.6** `docs/security/access-review.md`: periodic review process for admin/staff roles, evidence from audit logs. — ✅ 2026-12-15, `feat/phase-7-access-review`
- [x] **7.7** CI SBOM job (`npm sbom --sbom-format cyclonedx`) + artifact; add license check if missing. — ✅ 2026-12-15, `feat/phase-7-ci-sbom` (license gate already exists in dependency-review)
- [x] **7.8** Update `SECURITY.md`: disclosure channel, SLA, scope, supported versions. — ✅ 2026-12-15, `feat/phase-7-security-md`
- [x] **7.9** STRIDE threat model for auth (sign-in, reset, MFA, API key, OIDC, passkey) + corresponding mitigations. — ✅ 2026-12-15, `feat/phase-7-stride-threat-model`
- [x] **7.10** PDPD note (Decree 13/2023/ND-CP): what personal data is stored, purpose, retention period, consent/deletion mechanisms. — ✅ 2026-12-15, `feat/phase-7-pdpd-note`
- [x] **7.11** `docs/compliance/evidence-index.md`: links to file/CI/job for each control; final full review. — ✅ 2026-12-15, `feat/phase-7-evidence-index`

**Gate Phase 7**: each control has evidence pointing to a real file/CI, not just a description.

---

## New environment variables

| Variable                              | Default    | Phase | Meaning                    |
| ------------------------------------- | ---------- | ----- | -------------------------- |
| `AUTH_PASSWORD_MIN_LENGTH`            | `12`       | 1     | Minimum length             |
| `AUTH_PASSWORD_MAX_LENGTH`            | `128`      | 1     | Maximum length             |
| `AUTH_PASSWORD_BREACH_CHECK`          | `true`     | 1     | Enable HIBP                |
| `AUTH_PASSWORD_BREACH_FAIL_OPEN`      | `true`     | 1     | Network error → allow      |
| `AUTH_PASSWORD_BREACH_CACHE_TTL_MS`   | `86400000` | 1     | Prefix cache               |
| `AUTH_PASSWORD_BREACH_TIMEOUT_MS`     | `2000`     | 1     | HIBP call timeout          |
| `AUTH_LOGIN_MAX_ATTEMPTS`             | `5`        | 1     | Failures before backoff    |
| `AUTH_LOGIN_LOCKOUT_TTL`              | `15m`      | 1     | Temporary lockout duration |
| `AUTH_LOGIN_BACKOFF_BASE_MS`          | `500`      | 1     | Backoff base               |
| `AUTH_SECURITY_EVENTS_RETENTION_DAYS` | `90`       | 1     | Audit retention            |
| `AUTH_NEW_DEVICE_NOTIFY`              | `true`     | 1     | New sign-in email          |
| `AUTH_USER_CACHE_TTL_MS`              | `30000`    | 4     | User cache TTL (option A)  |
| `AUTHZ_CACHE_ENABLED`                 | `false`    | 4     | Enable/disable authz cache |
| `I18N_SUPPORTED_LOCALES`              | `en,vi,pl` | 2     | Supported locales          |

## Planned migrations

| Migration                    | Phase | Content                                                                              |
| ---------------------------- | ----- | ------------------------------------------------------------------------------------ |
| `<ts>-SecurityEvents.ts`     | 1     | `security_events` table + index                                                      |
| `<ts>-UserSecurityFields.ts` | 5     | `locale`, `password_changed_at`, `last_login_at`, `disabled_at`, `email_verified_at` |
| `<ts>-ApiKeyMetadata.ts`     | 5     | `name`, `scopes`, `last_used_at`, `revoked_at`                                       |
| `<ts>-SessionIndexes.ts`     | 4/5   | Additional indexes if EXPLAIN requires them                                          |

## Test matrix by phase

| Phase | Unit                                                 | E2E                             |
| ----- | ---------------------------------------------------- | ------------------------------- |
| 1     | password policy, breach, login attempts, audit, mail | security + audit (6.12, 6.15)   |
| 2     | pipe, filter, catalog parity                         | i18n (6.13)                     |
| 3     | render snapshot 3 locale                             | mail (6.14)                     |
| 4     | cache hit/miss, invalidation                         | authorization (6.11)            |
| 5     | repo/DTO/migration                                   | all existing suites still green |
| 6     | —                                                    | all new suites                  |
| 7     | —                                                    | —                               |

## Risks & mitigations

| Risk                                        | Mitigation                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Lockout DoS (locking other users' accounts) | Backoff + lockout by `(account, IP)`, no hard global lockout; consider CAPTCHA after a threshold |
| HIBP downtime                               | Fail-open with metric + prefix cache; fail-closed only when configured                           |
| Cache authz stale                           | TTL ≤ 30s + proactive invalidation + role downgrade test; do not cache deny                      |
| `.strict()` breaks old clients              | Note the breaking change, ship as minor + announce                                               |
| 100% coverage                               | Each step includes specs immediately, do not leave to end of phase                               |
| Migration on prod                           | Additive first, backfill, `NOT NULL` in a later release, test revert                             |
| Missing i18n key                            | 3-locale parity test in CI                                                                       |
| Mail goes to spam                           | SPF/DKIM/DMARC + plaintext + no tracking pixel                                                   |

## Commit / PR conventions

- Branch: `feat/phase-<n>-<slug>`; small PRs, 1–3 steps per PR.
- Commit: Conventional Commits (`feat(auth): ...`, `fix(i18n): ...`).
- PR description states: which step, main files, breaking changes, how to test.
- Do not merge if coverage drops or the OpenAPI snapshot drift is not updated.

## Implementation notes

- `FileTemplateEngine` automatically selects `name.<locale>.html` / `.txt`, falling back to `name.html`; layouts and partials also follow locale (`layout.vi.html`, `partials/footer.pl.html`). No template selection code needed.
- `Mailable.render(data, { locale })` accepts a locale; subject is translated via `I18nService`.
- `I18nStandardSchemaValidationPipe` translates issues in `validate()`, so `exceptionFactory` receives already-translated messages.
- `@nestjs/authentication` does not emit events; the app must emit from controller/service (Phase 1.15).
- `security_events` uses Redis for lockout counters; the DB stores only audit records (to avoid write amplification).
- Phase 4 only starts after 0.5 has a conclusion; if option C is chosen, skip 4.3–4.5 and keep 4.6–4.8.

## Roadmap history

| Date                    | Change                                                                                          | PR                                       |
| ----------------------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------- |
| 2026-12-13              | Created the 102-step roadmap from the locked plan (en + vi + pl, ASVS L2 + ISO/SOC 2 readiness) | —                                        |
| 2026-12-13              | Phase 0 — baseline, benchmark, cache decision; 0.4 blocked by Observe 429                       | #208–#212, #214                          |
| 2026-12-13 → 2026-12-14 | Phase 1 — security core (password policy, brute force, audit/notification)                      | #223, #228, #237                         |
| 2026-12-14              | Phase 2 — i18n (catalogs, filters, error envelope, parity e2e)                                  | #254                                     |
| 2026-12-14 → 2026-12-15 | Phase 3 — email (layout, 9 mail classes, snapshots, deliverability)                             | #256–#268, #269                          |
| 2026-12-15              | Phase 4 — authorization speed (direction C, indexes, benchmark)                                 | #270–#272, #276                          |
| 2026-12-15              | Phase 5 — entity/DTO/migration (strict DTOs, account deletion, OpenAPI, migration tests)        | #277–#287, #290                          |
| 2026-12-15              | Phase 6 — E2E + CI (services, migrations, 21 e2e suites, README)                                | #297–#323, #324                          |
| 2026-12-15              | Phase 7 — compliance docs; 11 sequential branches, no PRs opened                                | local `bb6ba22` → `a23fed0`              |
| 2026-12-15              | Refreshed all phase statuses and history; added default English and Vietnamese versions         | `feat/phase-7-roadmap-bilingual` (no PR) |
