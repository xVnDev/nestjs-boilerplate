<p align="center">
  <a href="https://nestjs.com/" target="_blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="NestJS logo" /></a>
</p>

<h1 align="center">NestJS Boilerplate</h1>

<p align="center">
  A production-ready NestJS 12 starter: typed configuration, PostgreSQL, Redis, authentication, observability, and a CI pipeline that runs tests, CodeQL, and SonarQube Cloud.
</p>

<p align="center">
  <a href="https://github.com/xVnDev/nestjs-boilerplate/actions/workflows/ci.yml"><img src="https://github.com/xVnDev/nestjs-boilerplate/actions/workflows/ci.yml/badge.svg?branch=master&event=push" alt="CI" /></a>
  <a href="https://github.com/xVnDev/nestjs-boilerplate/security/code-scanning"><img src="https://img.shields.io/badge/CodeQL-security--and--quality-2f6f9f" alt="CodeQL" /></a>
  <a href="https://sonarcloud.io/summary/new_code?id=xVnDev_nestjs-boilerplate"><img src="https://sonarcloud.io/api/project_badges/measure?project=xVnDev_nestjs-boilerplate&metric=alert_status" alt="SonarQube quality gate" /></a>
  <a href="https://github.com/xVnDev/nestjs-boilerplate/releases"><img src="https://img.shields.io/github/v/tag/xVnDev/nestjs-boilerplate?label=version" alt="Latest release" /></a>
  <a href="https://nodejs.org/"><img src="https://img.shields.io/badge/node-%3E%3D24-339933?logo=nodedotjs&logoColor=white" alt="Node.js >= 24" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/xVnDev/nestjs-boilerplate" alt="License" /></a>
</p>

## Description

This is a working backend, not a hello-world: every feature below is wired into `src/app.module.ts`, covered by tests, and configured through `.env`. Modules that need an external service (PostgreSQL or Redis) stay off until their settings are present, so the app boots and the test suite passes with nothing installed.

- **NestJS 12** with **ESM**, strict TypeScript 6, typed configuration, and Zod-validated environment variables.
- **Authentication** with browser sessions, JWT access and rotating refresh tokens, TOTP MFA, magic links, passkeys, Google sign-in, API keys, email verification, and password reset.
- **Authorization** that is default-deny, with policies, roles, and per-route permissions.
- **PostgreSQL** through TypeORM, migrations, read replicas, and an optional data source.
- **Redis** for the shared cache, read replicas, single-flight reads, and BullMQ queues.
- **Operational tooling**: structured logging, security headers, CORS, CSRF, rate limiting, i18n, mail, file storage, scheduled tasks, HTTP clients, and NestJS Observe.
- **OpenAPI 3.1** reference served by Scalar.
- **Quality gates**: Vitest unit and e2e tests, coverage thresholds, Prettier, oxlint, CodeQL, dependency review, SonarQube Cloud, commitlint, and Dependabot.

## Requirements

- [Node.js](https://nodejs.org/) `>= 24` (the CI matrix also runs the current LTS, Node 26)
- npm (the repository ships a `package-lock.json`)
- Optional: PostgreSQL 16+ for the database and auth stack
- Optional: Redis 7+ for shared caching and queues
- Optional: Docker for the production image

## Getting started

```bash
git clone https://github.com/xVnDev/nestjs-boilerplate.git
cd nestjs-boilerplate
npm ci
cp .env.example .env
```

Generate the secrets you plan to use, then put them in `.env`:

```bash
openssl rand -base64 32 # JWT_SECRET
openssl rand -base64 32 # STORAGE_SIGNING_KEY
openssl rand -base64 32 # TOTP_ENCRYPTION_KEYS (enables MFA)
```

Start the app:

```bash
# development with watch mode
npm run start:dev

# production build
npm run build
npm run start:prod
```

The root route answers without a database, so `GET http://localhost:3000/` works immediately.

### Enable PostgreSQL and authentication

The auth stack is registered only when a database is enabled. Start PostgreSQL, then set at least:

```dotenv
DATABASE_ENABLED=true
DATABASE_HOST=127.0.0.1
DATABASE_PORT=5432
DATABASE_USERNAME=postgres
DATABASE_PASSWORD=postgres
DATABASE_NAME=nestjs_boilerplate
JWT_SECRET=<at least 32 bytes>
```

Apply the migrations and start the app again:

```bash
npm run migration:run
npm run start:dev
```

`npm run migration:generate -- src/typeorm/migrations/Name` creates a migration after an entity change. Use migrations instead of `DATABASE_SYNCHRONIZE=true` outside development.

### API reference

The Scalar API reference and its JSON definition are served under the configured `API_PREFIX` (default `api`). Application routes are mounted at the root.

| Document | Reference                        | JSON                                  |
| -------- | -------------------------------- | ------------------------------------- |
| API      | `http://localhost:3000/api/docs` | `http://localhost:3000/api/docs-json` |

The document offers both credential types: the `HttpOnly` session cookie set by `POST /auth/sign-in`, and `Authorization: Bearer <access token>` from `POST /auth/token`.

The reference UI is configurable through `openApiDocument.ui` in `src/config/openapi.config.ts`: `'scalar'` (default), `'swagger'`, or `false` to serve the JSON document only.

Request bodies are strict: a field a route does not name answers `400` with `validation.unrecognized_keys`, so a typo cannot silently become a no-op. Query strings a route validates are strict the same way: `GET /users` reads only `limit` (1–100, default 20) and `cursor`, the `nextCursor` of the page before.

### Error responses

Every refused request answers with the same envelope, documented as `ApiError` in the reference:

```json
{
  "statusCode": 400,
  "errorCode": "validation_failed",
  "message": "The request is invalid",
  "details": [{ "field": "email", "code": "validation.email.invalid" }],
  "requestId": "8c0f9d2e-1a2b-4c3d-8e4f-5a6b7c8d9e0f"
}
```

- `statusCode` repeats the HTTP status.
- `errorCode` is stable across releases; clients match on it, never on `message`.
- `message` is translated to the locale the request resolved to (`?lang`, `x-lang`, then `Accept-Language`).
- `details` names the refused fields with the i18n key of each message, and the values its message fills; it is absent when the error is not about a field.
- `requestId` is the id the response returns in `x-request-id`, so a client can quote it in a report.

Every route documents this body on the error statuses it can answer. The text behind `message` and `details[].code` lives in `src/i18n`; see [`docs/i18n-keys.md`](docs/i18n-keys.md).

## Scripts

| Script                     | Description                                   |
| -------------------------- | --------------------------------------------- |
| `npm run start:dev`        | Start in watch mode, loading `.env`           |
| `npm run start:debug`      | Start in watch mode with the Node.js debugger |
| `npm run start:prod`       | Run the compiled app from `dist/`             |
| `npm run build`            | Compile with the Nest CLI                     |
| `npm run lint`             | Type-aware oxlint over `src/` and `test/`     |
| `npm run lint:fix`         | Lint and auto-fix                             |
| `npm run format`           | Format source, tests, and root config files   |
| `npm run format:check`     | Check formatting without writing              |
| `npm run typecheck`        | Type-check the project without emitting       |
| `npm test`                 | Run unit tests                                |
| `npm run test:watch`       | Run unit tests in watch mode                  |
| `npm run test:cov`         | Run unit tests with V8 coverage               |
| `npm run test:e2e`         | Run the e2e suite                             |
| `npm run migration:run`    | Apply pending migrations                      |
| `npm run migration:revert` | Revert the last migration                     |
| `npm run migration:show`   | List applied and pending migrations           |
| `npm run deploy`           | Deploy with NestJS Mau                        |

### E2E tests

`npm run test:e2e` runs every `test/*.e2e-spec.ts` with Vitest. The suites that
need PostgreSQL or a JWT signing key are gated by
`describe.skipIf(!isDbE2eEnabled())`; they are skipped when the app has no
database. The rest - app, CORS, CSRF, rate limiting, request id, validation,
localized errors and the served OpenAPI documents - run anywhere.

To run the database-backed suites locally, start PostgreSQL and Redis, then set
at least these values in `.env` (or export them):

```dotenv
DATABASE_ENABLED=true
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/nestjs_boilerplate
REDIS_URL=redis://127.0.0.1:6379
JWT_SECRET=<at least 32 bytes>
TOTP_ENCRYPTION_KEYS=<32+ character key>   # optional: MFA suites set a test key if absent
```

Then apply the migrations and run the suite:

```bash
npm run migration:run
npm run test:e2e
```

`test/helpers/app.factory.ts` boots the real `AppModule` with an in-memory mail
transport, a cheaper password hasher and an isolated cache, then applies the
migrations. `resetTestState()` truncates user-owned rows and clears the mailbox
and cache between tests, so the suites can share one database.

| Suite                                | What it covers                                                     |
| ------------------------------------ | ------------------------------------------------------------------ |
| `auth-sessions`                      | Idle and absolute TTL, single revoke, sign out everywhere          |
| `auth-tokens`                        | Rotation, reuse detection, revoke, expired tokens                  |
| `auth-mfa` / `auth-passkey`          | TOTP, recovery codes, MFA lockout; WebAuthn with a virtual key     |
| `auth-magic-link`                    | Link and code expiry, browser binding, cooldown and guess limits   |
| `auth` / `api-keys`                  | Core auth flows; key scopes, last use, revoke and expiry           |
| `authorization`                      | Customer/staff/admin matrix, 401 vs 403, deleted user, role change |
| `security`                           | Headers, CSRF, body size, unknown fields, breach, lockout          |
| `i18n` / `mail`                      | Localized errors; localized verification mail and its parts        |
| `audit`                              | `security_events` rows and secret redaction                        |
| `openapi`                            | Served references, error envelope, security schemes, schema        |
| `migrations` / `auth-store-contract` | Migration up/down and the storage contract                         |

CI starts `postgres:18` and `redis:7` service containers, supplies the same
environment with a fixed test-only `JWT_SECRET`, runs `npm run migration:run`
before `npm run test:e2e`, and therefore executes every suite without skips.

## Project structure

```text
src/
  common/       cache, setup (CORS, CSRF, OpenAPI), shared utilities
  config/       typed config factories and Zod environment validation
  i18n/         translation catalogs per locale
  mail/         templates and mailable classes
  modules/
    auth/       providers, controllers, services, entities, handlers
    authorization/
    users/      accounts, roles, policies, repository
  typeorm/      data source and migrations
test/           e2e suites for app, auth (sessions, tokens, MFA, magic links,
                passkeys, API keys), authorization, security, i18n, mail,
                audit, OpenAPI, migrations, CORS, CSRF and rate limiting;
                helpers/ boots the app and seeds users, keys and events
```

Placeholders under `src/common` and `src/modules` show where new decorators, guards, pipes, filters, and domain modules belong.

## Configuration

Every variable is validated at boot by `src/config/env.validation.ts`, and the full commented list lives in [`.env.example`](./.env.example). Each section below covers the module it configures.

## Authentication and authorization

Sign-in, sessions, emailed links, MFA, passkeys, and permissions come from `@nestjs/authentication` and `@nestjs/authorization`. `AuthStackModule` in `src/modules/auth/auth-stack.module.ts` registers them, and `src/app.module.ts` loads it with `ConditionalModule.registerWhen()` under the same `DATABASE_ENABLED` condition as TypeORM, so the app and its tests boot without a database.

With the stack on, sessions, refresh tokens, email tokens, passkeys, MFA secrets, API keys, and accounts live in PostgreSQL, through the entities in `src/modules/auth/entities` and the migrations in `src/typeorm/migrations`. Run `npm run migration:run` before starting the app and `npm run migration:generate -- src/typeorm/migrations/Name` after changing an entity.

### Credentials

Three providers authenticate a request, tried in order:

1. **Session** (`SessionAuth`, order 0): the `HttpOnly` session cookie, `__Host-sid` on HTTPS and `sid` otherwise.
2. **JWT** (`JwtAuth`, order 1): `Authorization: Bearer <access token>` for mobile and API clients, with a rotating refresh token.
3. **API key** (`ApiKeyAuth`, order 2): `Authorization: Bearer cat_<id>_<secret>` for scripts and partner systems. Only a hash is stored, and a key never satisfies an MFA requirement.

Verification and reset mail link to `APP_URL` plus the configured page path, and that page posts the token back to the API. Passkeys, magic links, and Google sign-in round out the browser flows.

| Method | Path                                    | Access                      |
| ------ | --------------------------------------- | --------------------------- |
| GET    | `/`                                     | public                      |
| POST   | `/auth/sign-up`                         | public                      |
| POST   | `/auth/sign-in`                         | public                      |
| POST   | `/auth/sign-out`                        | public                      |
| POST   | `/auth/sign-out-everywhere`             | authenticated               |
| GET    | `/auth/sessions`                        | authenticated               |
| DELETE | `/auth/sessions/:id`                    | authenticated               |
| GET    | `/auth/security-events`                 | authenticated               |
| POST   | `/auth/token`                           | public                      |
| POST   | `/auth/token/refresh`                   | public                      |
| POST   | `/auth/token/revoke`                    | public                      |
| POST   | `/auth/email/verify`                    | public                      |
| POST   | `/auth/email/verification`              | authenticated               |
| POST   | `/auth/password/forgot`                 | public                      |
| POST   | `/auth/password/reset`                  | public                      |
| POST   | `/auth/magic-link`                      | public                      |
| POST   | `/auth/magic-link/consume`              | public                      |
| POST   | `/auth/magic-link/code`                 | public                      |
| POST   | `/auth/token/code`                      | public                      |
| POST   | `/auth/magic-link/hand-off`             | public                      |
| POST   | `/auth/token/handoff`                   | public                      |
| POST   | `/auth/mfa/enroll`                      | authenticated               |
| POST   | `/auth/mfa/replace`                     | authenticated, MFA verified |
| POST   | `/auth/mfa/confirm`                     | authenticated               |
| POST   | `/auth/mfa/disable`                     | authenticated, MFA verified |
| POST   | `/auth/mfa/verify`                      | authenticated               |
| GET    | `/auth/oidc/:provider/login`            | public                      |
| GET    | `/auth/oidc/:provider/callback`         | public                      |
| POST   | `/auth/passkeys/registration/options`   | authenticated               |
| POST   | `/auth/passkeys/registration`           | authenticated               |
| GET    | `/auth/passkeys`                        | authenticated               |
| DELETE | `/auth/passkeys/:id`                    | authenticated               |
| POST   | `/auth/passkeys/authentication/options` | public                      |
| POST   | `/auth/passkeys/authentication`         | public                      |
| POST   | `/auth/api-keys`                        | session cookie              |
| GET    | `/auth/api-keys`                        | session cookie              |
| DELETE | `/auth/api-keys/:id`                    | session cookie              |
| GET    | `/me`                                   | authenticated               |
| PATCH  | `/me/email`                             | authenticated               |
| DELETE | `/me`                                   | authenticated, MFA verified |
| GET    | `/users`                                | staff, admin                |
| GET    | `/users/:id`                            | owner, staff, admin         |
| PATCH  | `/users/:id/roles`                      | admin                       |

### Multi-factor authentication

Set `TOTP_ENCRYPTION_KEYS` to a comma-separated list of 32+ character keys to enable TOTP. The first key encrypts new secrets; the rest remain valid for decryption during key rotation. Enrollment returns the secret and `otpauth://` URI, confirmation returns recovery codes, and enabling MFA revokes every other session and token while keeping the current verified browser session.

- `AUTH_MFA_ISSUER` (default `nestjs-boilerplate`): issuer shown by authenticator apps.
- `AUTH_MFA_WINDOW` (default `1`): accepted TOTP time steps on either side.
- `AUTH_MFA_MAX_ATTEMPTS` (default `5`) and `AUTH_MFA_LOCKOUT_WINDOW` (default `15m`): second-factor attempt limit.
- `AUTH_MFA_RECOVERY_CODES` (default `10`): recovery codes generated at confirmation.
- `AUTH_MFA_PENDING_TTL` (default `10m`): lifetime of a pending enrollment or sign-in challenge.

### Magic links and handoff

`POST /auth/magic-link` mails a single-use link and, when enabled, a short code. Links are bound to the requesting browser by default, and the code path signs in without the link. The handoff endpoints move a browser session to a token client with PKCE, for desktop and mobile apps.

- `AUTH_MAGIC_LINK_PATH` (default `/magic-link`), `AUTH_MAGIC_LINK_TTL` (default `15m`), `AUTH_MAGIC_LINK_BIND_TO_BROWSER` (default `true`).
- `AUTH_MAGIC_LINK_CODE_ENABLED` (default `true`), `AUTH_MAGIC_LINK_CODE_LENGTH` (default `6`), `AUTH_MAGIC_LINK_CODE_MAX_ATTEMPTS` (default `5`), `AUTH_MAGIC_LINK_CODE_MAX_PER_EMAIL` (default `3`), `AUTH_MAGIC_LINK_CODE_TTL` (default `15m`).
- `AUTH_HANDOFF_ALLOWED_REDIRECT_URIS` (empty by default), `AUTH_HANDOFF_TTL` (default `2m`), `AUTH_HANDOFF_MAX_PENDING_PER_USER` (default `5`).

### Passkeys

WebAuthn registration and authentication are on by default and bound to `APP_URL`, which works on `localhost`. Set the relying party explicitly behind a proxy or on a custom domain:

- `AUTH_PASSKEY_RP_ID` (default: hostname of `APP_URL`)
- `AUTH_PASSKEY_RP_NAME` (default: `APP_NAME`)
- `AUTH_PASSKEY_ORIGINS` (default: `APP_URL`): comma-separated origins allowed to use passkeys.

### Google sign-in

Create a Web application OAuth client in the Google Cloud console and register `APP_URL` + `/auth/oidc/google/callback` as an authorized redirect URI. The OIDC module, its routes, and the account linker load only when both values are set:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`

### API keys

API keys are created, listed, and revoked from the web app only: the routes accept a session cookie, so a leaked key cannot mint or revoke keys. A key carries an optional name and its scopes (`read`, `write`), is shown once at creation, stored as a hash, and expires after ninety days. Revoking is soft: the key stops authenticating from the next request on, while its row and revoke time stay in the list. Every use writes `lastUsedAt` at most once a minute.

### Account deletion and activity

`DELETE /me` needs the password and the word `DELETE` in the body, plus MFA verification when the account has it. It ends every session and refresh token, disables MFA and removes its recovery codes and passkeys, revokes every API key, then soft-deletes the row: the address becomes `deleted-<id>@invalid`, the hash, roles and locale are cleared, and linked external identities are removed, so signing in with one again starts a new account. The audit trail keeps the id. `GET /auth/security-events` answers the newest 50 events of the signed-in account, newest first, with any credential or token in the details replaced by `[redacted]`.

### Sessions and tokens

- `JWT_SECRET`: signing key for access tokens, at least 32 bytes (`openssl rand -base64 32`). Required once the stack loads.
- `AUTH_JWT_ISSUER` (default `APP_URL`), `AUTH_JWT_AUDIENCE` (default `nestjs-boilerplate`): access-token claims.
- `AUTH_ACCESS_TOKEN_TTL` (default `15m`), `AUTH_REFRESH_TOKEN_TTL` (default `30d`), `AUTH_REFRESH_TOKEN_ABSOLUTE_TTL` (default `90d`): token lifetimes.
- `AUTH_SESSION_ABSOLUTE_TTL` (default `7d`), `AUTH_SESSION_IDLE_TTL` (default `1d`), `AUTH_SESSION_TOUCH_INTERVAL` (default `1m`): session lifetimes and how often activity is written.
- `AUTH_SESSION_COOKIE_NAME` (default `__Host-sid` or `sid`), `AUTH_SESSION_COOKIE_SECURE` (default `true`), `AUTH_SESSION_COOKIE_SAME_SITE` (default `lax`): session cookie. Set `secure` to `false` only for plain HTTP on a host other than localhost.
- `AUTH_EMAIL_VERIFICATION_PATH` (default `/verify-email`), `AUTH_PASSWORD_RESET_PATH` (default `/reset-password`): pages the mailed links point at.
- `AUTH_PASSWORD_LOG_N` (default `17`): scrypt cost, log2 of N. Lower it only in tests.
- `AUTH_ALLOW_IN_MEMORY_STORAGE` (default `false`): lets production boot on in-memory auth storage. Never enable it there.

Templates for the mails live in `src/mail/templates`, and `CSRF_TRUSTED_ORIGINS` also decides which origins may use the session cookie.

### Authorization

Authorization is default-deny: every handler needs `@Can(Policy, 'ability')` from `@nestjs/authorization`, `@Can.Anyone()` for a signed-in user without a specific permission, or `@Public()` for a guest route. `UserPolicy` in `src/modules/users/users.policy.ts` answers the account checks, and its `before()` lets an administrator through every one of them.

Two roles exist: `staff` can list accounts and read any account, and `admin` can do everything, including changing roles. A customer can read their own account. See the [NestJS authentication](https://docs.nestjs.com/security/authentication) and [authorization](https://docs.nestjs.com/security/authorization) docs for the package API.

The auth routes carry their own rate limits next to the app-wide throttler: sign-up allows 10 attempts an hour, sign-in and token issuance 30 per 15 minutes, and token refresh and password reset 10 per 15 minutes. A second, `account` throttler counts by `${email}|${ip}` where a body carries an email. Counters live in the shared cache, so instances on the same Redis count together.

## Security

`app.useSecurityHeaders()` in `src/main.ts` applies the Helmet defaults Nest ships with a stricter framing policy and a CSP relaxed only for the Scalar reference. CORS, CSRF, and rate limiting are configured separately, and all secrets in configuration are validated at boot.

### Password policy and breach check

New passwords are checked against the Have I Been Pwned range API before they
are hashed. Only the first five characters of the SHA-1 digest leave the app,
and the result is cached by prefix, so a lookup never reveals a password.

- `AUTH_PASSWORD_MIN_LENGTH` (default `12`) and `AUTH_PASSWORD_MAX_LENGTH` (default `128`): accepted length range; the minimum cannot be set below 8.
- `AUTH_PASSWORD_BREACH_CHECK` (default `true`): turns the lookup on.
- `AUTH_PASSWORD_BREACH_FAIL_OPEN` (default `true`): a failed or slow lookup lets the password through. Set `false` to reject it with `503` instead.
- `AUTH_PASSWORD_BREACH_CACHE_TTL_MS` (default `86400000`) and `AUTH_PASSWORD_BREACH_TIMEOUT_MS` (default `2000`): cache lifetime and request timeout.
- A breached password answers `400` with `errorCode: password_breached`; the account is not created or changed.

### Brute-force protection

Sign-in, token issuance, sign-up and password-reset requests count failures in
a sliding window keyed by account and client IP. A failure below the limit
answers `401` with a `Retry-After` header; reaching the limit answers `429`
with `errorCode: too_many_login_attempts`, even when the password is correct.
A successful sign-in clears the counter, and Redis errors fail open.

- `AUTH_LOGIN_MAX_ATTEMPTS` (default `5`) and `AUTH_LOGIN_WINDOW` (default `15m`): failures tolerated per account and address.
- `AUTH_LOGIN_LOCKOUT_TTL` (default `15m`): how long a blocked key stays blocked.
- `AUTH_LOGIN_BACKOFF_BASE_MS` (default `500`): first wait after a failure, doubled on each further one.
- `AUTH_LOGIN_STUFFING_MAX_ACCOUNTS` (default `10`) and `AUTH_LOGIN_STUFFING_WINDOW` (default `1h`): distinct accounts from one IP before that address is blocked.

The `security_events` table records these events with credentials replaced by
`[redacted]`. `AUTH_SECURITY_EVENTS_RETENTION_DAYS` (default `90`) sets how long
rows are kept; a nightly job deletes older ones.

### CORS

Cross-origin requests are answered by `app.enableCors()` in `src/main.ts`, with the options from `src/config/cors.config.ts`, loaded in `src/app.module.ts`:

- `CORS_ENABLED` (default `true`): applies the policy; `false` answers without CORS headers.
- `CORS_ORIGINS` (default `*`): comma-separated origins allowed to call the API. Every entry must be a serialized origin such as `https://app.example.com`; an empty value allows none, and mixing `*` with explicit origins stops the app at startup.
- `CORS_CREDENTIALS` (default `false`): lets browsers send cookies and authorization headers on cross-origin requests. The wildcard cannot carry credentials, so it requires explicit `CORS_ORIGINS`.
- `CORS_METHODS` (default `GET,HEAD,PUT,PATCH,POST,DELETE`): methods advertised in the preflight response.
- `CORS_ALLOWED_HEADERS` and `CORS_EXPOSED_HEADERS` (empty by default): comma-separated header lists. Without an allow list, the middleware echoes the headers the browser asks for.
- `CORS_MAX_AGE` (default `86400`): seconds a browser may cache the preflight response.

CORS is a browser policy: other clients are not blocked by it. See the [NestJS CORS docs](https://docs.nestjs.com/security/cors) for the complete option list.

### CSRF protection

`app.enableCsrfProtection()` is called in `src/main.ts` with the options from `src/config/csrf.config.ts`, loaded in `src/app.module.ts`. A state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`, ...) that a browser reports as cross-origin is rejected with a `403`; the check runs before middleware, body parsing, guards and handlers:

- `CSRF_ENABLED` (default `true`): turns the check on; `false` answers without it.
- `CSRF_TRUSTED_ORIGINS`: comma-separated origins that may send state-changing cross-origin requests, such as a separate admin front end. Each entry is a serialized origin like `https://admin.example.com`. Origins allowed by CORS are not trusted implicitly.
- `CSRF_EXCLUDE`: comma-separated routes that skip the check, such as `webhooks/github` for a webhook sender that sets an `Origin` header. Routes are matched exactly and declared without a leading slash, as in the route table above.

`GET`, `HEAD` and `OPTIONS` requests always pass, and clients that send neither `Sec-Fetch-Site` nor `Origin` - curl, servers, tests - are allowed. Behind a proxy that rewrites `Host`, preserve the original header or list the public origin in `CSRF_TRUSTED_ORIGINS`. See the [NestJS CSRF docs](https://docs.nestjs.com/security/csrf) for exclusions by method, trusted origins and token-based protection.

### Rate limiting

`ThrottlerModule.forRootAsync()` is registered in `src/app.module.ts` from `src/config/throttler.config.ts`, and `ThrottlerGuard` is bound app-wide as an `APP_GUARD`, so every route is limited per client:

- `THROTTLE_TTL_MS` (default `60000`): length of the window in milliseconds.
- `THROTTLE_LIMIT` (default `100`): requests a client may send per window.
- `THROTTLE_BLOCK_DURATION_MS` (default `60000`): how long a client stays blocked after exceeding the limit; `0` blocks only until the window ends.
- `THROTTLE_ACCOUNT_TTL_MS` (default `900000`) and `THROTTLE_ACCOUNT_LIMIT` (default `5`): the named `account` window used by the auth routes, counted by email address and client IP.

A client over the limit gets `429 Too Many Requests`, with `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` on every response and a `Retry-After` header once blocked. Override the limits on a controller or handler with `@Throttle({ default: { limit: 5, ttl: 60000 } })`, and skip one with `@SkipThrottle()`.

Counters are kept in the shared cache by `CacheThrottlerStorage` in `src/common/cache/cache-throttler.storage.ts`, registered as the `storage` of `ThrottlerModule`. With Redis configured, every instance counts against one budget and a restart or deploy does not reset it; without Redis the cache, and therefore the counters, stay in memory per process. Each counter is stored under `throttle:<throttler>:<key>`, where the key identifies the route and the tracked client, for as long as the window or the block lasts.

Reading, counting and writing a counter are separate steps, so two instances handling the same client at the same instant can both read the same count and miss a hit. That slack is acceptable for abuse protection; when every request must be counted exactly, replace the class with one built on `ioredis` and a Lua script (`INCR` plus `PEXPIRE`) that increments atomically. Clients are identified by IP address, so behind a proxy enable `trust proxy` on the HTTP adapter. See the [NestJS rate limiting docs](https://docs.nestjs.com/security/rate-limiting) for named throttlers.

## Caching

`CacheModule.registerAsync()` is registered globally in `src/app.module.ts` from `src/config/cache.config.ts`. It uses the in-memory store by default, so no service is needed to boot, and switches to Redis when `CACHE_REDIS_URL`, `REDIS_URL` or the shared `REDIS_*` settings are configured:

- `CACHE_NAMESPACE` (default `cache`): prefix of every key the store receives.
- `CACHE_TTL_MS` (default `60000`): default time to live in milliseconds; `0` keeps entries until they are removed or the store restarts.
- `CACHE_REDIS_URL`: optional Redis URL. When set, the in-memory store is replaced by one shared Redis instance that receives every write. Leave it empty to fall through to the URLs below, or use none of them for a per-instance in-memory cache.
- `REDIS_URL`: optional shared fallback. When `CACHE_REDIS_URL` is empty, the cache uses this URL instead.
- `CACHE_REDIS_READ_URLS`: optional comma-separated list of read-only replica URLs. Every read starts at the next healthy replica (round-robin), so hits spread evenly and each request reads from one replica. Without it, reads use the primary. Replicas are copies of the primary, so a miss is answered by the primary instead of walking every replica. Only an unreachable replica is skipped, for a 30-second cooldown. Writes, deletes and clears only ever reach the primary; replicas follow it through Redis replication.

The primary is resolved in this order: `CACHE_REDIS_URL` → `REDIS_URL` → a URL built from the shared settings (`REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_DB`, `REDIS_TLS`). The last step only applies when at least one of those settings differs from its default, so the validated defaults that `@nestjs/config` leaves in the environment keep the in-memory cache; it builds `rediss://` when `REDIS_TLS=true` and includes the database in the path.

Configuring `CACHE_REDIS_READ_URLS` without any of those primary settings is a startup error, because there would be nowhere to send writes.

When Redis is unreachable, a read is logged and treated as a cache miss: the caller gets `undefined` instead of an exception, so the app keeps serving requests and repopulates the cache once Redis returns. Writes are dropped (and logged) in the same way. Point `CACHE_REDIS_URL` at the primary and `CACHE_REDIS_READ_URLS` at replicas so reads are spread without splitting writes.

The rate limit counters of `CacheThrottlerStorage` live in this cache too, so the same settings decide whether instances share one budget: Redis does, the in-memory default does not.

Inject `CACHE_MANAGER` (or the `Cache` class) to `get()`, `set()` and `del()` entries, and bind `CacheInterceptor` with `@UseInterceptors()` to cache `GET` responses. Override the key or TTL per route with `@CacheKey()` and `@CacheTTL()`. See the [NestJS caching docs](https://docs.nestjs.com/data/caching) for stores and interceptors.

### Single flight

For read-through caching, inject `CacheService` from `src/common/cache/cache.service.ts` and call `getOrSet()` instead of checking the cache yourself:

```ts
const user = await this.cache.getOrSet(`user:${id}`, () =>
  this.users.findById(id),
);
```

Concurrent calls for the same key share one in-flight factory call, so a hot key that expires sends one query instead of one per request; all callers wait for the same result. Pass a third argument to override `CACHE_TTL_MS` for that entry. A failed factory rejects every waiter and is not cached, so the next call retries.

The single flight is per process: with several app instances, each process runs the factory once. Pair it with jittered TTLs, or a distributed lock, when exactly one instance may compute the value.

## Database

`TypeOrmModule.forRootAsync()` is registered in `src/app.module.ts` from `src/config/typeorm.config.ts`, but stays off until `DATABASE_ENABLED=true` so the app boots - and the tests run - without a PostgreSQL instance:

- `DATABASE_ENABLED` (default `false`): registers the TypeORM data source.
- `DATABASE_URL`: optional full primary connection URL. When set, it replaces the discrete connection settings below, which is the easiest way to pass credentials with characters that need escaping. A `sslmode` in the URL configures TLS for that connection.
- `DATABASE_READ_URLS`: optional comma-separated list of read replica URLs. With it, TypeORM opens a pool on the primary and one on every replica: ordinary `SELECT`s go to a replica picked at random, while writes, transactions and `master` query runners use the primary. Without it, every query uses the primary. Replicas are read-only copies of the primary, so replication lag can make a fresh write briefly invisible to reads.
- `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DATABASE_NAME` and `DATABASE_SCHEMA` (defaults `127.0.0.1`, `5432`, `postgres`, `postgres`, `nestjs_boilerplate`, `public`): the PostgreSQL connection, used when `DATABASE_URL` is empty.
- `DATABASE_SSL` (default `false`): connects with TLS, accepting the server certificate. With `DATABASE_READ_URLS` it applies to the primary and every replica.
- `DATABASE_POOL_SIZE` (default `10`): maximum connections in each pool, so the app can open `(1 + number of replicas) ×` this value in total.
- `DATABASE_SYNCHRONIZE` (default `false`): lets TypeORM alter the schema on boot. Only enable it in development; use migrations in production.
- `DATABASE_MIGRATIONS_RUN` (default `false`): applies pending migrations at startup. Safe for a single instance; prefer `npm run migration:run` when several instances start together.
- `DATABASE_LOGGING` (default `false`): logs the SQL TypeORM runs.
- `DATABASE_RETRY_ATTEMPTS` (default `10`) and `DATABASE_RETRY_DELAY_MS` (default `3000`): connection retry policy.

The primary is resolved from `DATABASE_URL` first, then from the discrete settings, so read replicas work with either form. TypeORM picks a replica at random for each read query instead of round-robin, and it does not fall back to the primary when that replica fails: remove a failing replica from `DATABASE_READ_URLS`, or use a `master` query runner for the reads that must not fail.

Entities registered with `TypeOrmModule.forFeature([Entity])` are loaded automatically, and repositories are injected with `@InjectRepository(Entity)`. Inject `DataSource` or `EntityManager` for transactions and queries that bypass a repository. See the [NestJS TypeORM docs](https://docs.nestjs.com/data/typeorm) for entities, relations and migrations.

## Queues

BullMQ runs background jobs on Redis. The root configuration is registered globally in `src/app.module.ts` from `src/config/queue.config.ts`, but stays off until `QUEUE_ENABLED=true` so the app boots - and the tests run - without a Redis instance:

- `QUEUE_ENABLED` (default `false`): registers the BullMQ root configuration.
- `QUEUE_PREFIX` (default `queue`): namespace of the keys BullMQ writes to Redis.
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_DB`, `REDIS_TLS` (defaults `127.0.0.1`, `6379`, empty, empty, `0`, `false`): the connection.
- `QUEUE_JOB_ATTEMPTS` (default `3`) and `QUEUE_JOB_BACKOFF_DELAY` (default `1000` ms): retry policy for failed jobs, using exponential backoff.
- `QUEUE_REMOVE_ON_COMPLETE` (default `1000`) and `QUEUE_REMOVE_ON_FAIL` (default `5000`): how many finished jobs to keep.

Register a queue in a feature module with `BullModule.registerQueue({ name: 'mail' })`, inject it with `@InjectQueue('mail')`, and process its jobs with a `@Processor('mail')` class extending `WorkerHost`. See the [NestJS queues docs](https://docs.nestjs.com/application/queues) for details.

## Scheduled tasks

`ScheduleModule.forRoot()` is registered once in `src/app.module.ts` with the options from `src/config/schedule.config.ts`, which select which decorators the scheduler scans for:

- `SCHEDULE_CRON_JOBS` (default `true`): `@Cron()` handlers.
- `SCHEDULE_INTERVALS` (default `true`): `@Interval()` handlers.
- `SCHEDULE_TIMEOUTS` (default `true`): `@Timeout()` handlers.

Annotate a provider method with `@Cron('0 0 * * *')`, `@Interval(60_000)` or `@Timeout(5_000)` to run it, and inject `SchedulerRegistry` to list, pause or delete jobs at runtime. See the [NestJS task scheduling docs](https://docs.nestjs.com/techniques/task-scheduling) for details.

## HTTP clients

Outbound HTTP goes through `@nestjs/http-client`, built on the Node.js `fetch` API. `HttpClientModule.forRoot()` in `src/app.module.ts` sets defaults for every client, read from `src/config/http-client.config.ts`:

- `HTTP_CLIENT_USER_AGENT` (default `nestjs-boilerplate`): the `user-agent` header.
- `HTTP_CLIENT_TIMEOUT_MS` (default `10000`): per-attempt timeout in milliseconds; `0` disables it.
- `HTTP_CLIENT_RETRY_ENABLED` (default `true`): retries idempotent requests on connection errors, timeouts and `408`, `429`, `500`, `502`, `503` and `504`.
- `HTTP_CLIENT_RETRY_ATTEMPTS` (default `3`): total attempts, including the first one.
- `HTTP_CLIENT_RETRY_DELAY_MS` (default `200`) and `HTTP_CLIENT_RETRY_MAX_DELAY_MS` (default `30000`): exponential backoff with full jitter between attempts.

`forRoot()` registers no client by itself. A feature module adds the client it needs with `HttpClientModule.register({ baseUrl: 'https://api.example.com' })` and injects `HttpClient` (or a named client with `@InjectHttpClient('github')`). A client with a `baseUrl` only sends requests to that origin. See the [NestJS HTTP client docs](https://docs.nestjs.com/application/http-client) for details.

## Internationalization

`I18nModule.forRoot()` is registered in `src/app.module.ts` from `src/config/i18n.config.ts`. It is global, so any provider can inject `I18nService` (or call the `t()` helper) without importing the module.

Translations are JSON files under `src/i18n/<locale>/`, named after their namespace: `src/i18n/en/common.json` holds the `common.*` keys. `nest-cli.json` copies them into `dist/i18n` on build, and they reload when edited outside production.

- `I18N_DEFAULT_LOCALE` (default `en`): used when no resolver matches, and outside a request such as a cron job or a queue consumer.
- `I18N_SUPPORTED_LOCALES` (default `en,vi,pl`): comma-separated locale tags the app answers in. Regions resolve to their base language, so `pl-PL` becomes `pl`; an unsupported locale falls back to `I18N_DEFAULT_LOCALE`.
- The locale is resolved per request, in order, from the `?lang` query parameter, the `x-lang` header and `Accept-Language`.
- `missingKey` is `throw` outside production, so a missing translation fails the request and the tests, and `fallback` in production, where a missing key is served from the default locale with a warning.

Add a locale by creating `src/i18n/<locale>/` and listing it in `I18N_SUPPORTED_LOCALES`. See the [NestJS i18n docs](https://docs.nestjs.com/application/i18n) for validation messages, plural forms and formatting.

## Mail

`MailModule.forRoot()` is registered in `src/app.module.ts` from `src/config/mail.config.ts`. It is global, so any provider can inject `Mailer` (send and render mails) and `MailEvents` (sent and failed events).

A mail is a provider implementing `Mailable<TData>`: `render(data)` returns the subject, a template name and its context, or inline `html` built with the `html` tag. Bodies are HTML files under `src/mail/templates`, wrapped in `layout.html`, and the mail's locale picks `welcome.pl.html` before `welcome.html`. `nest-cli.json` copies the templates into `dist/mail/templates`.

- `MAIL_TRANSPORT` (default `file`): `file` writes `.eml` files to `MAIL_DIRECTORY` instead of sending them, `log` logs them, `smtp` uses `SMTP_URL` (STARTTLS on 587, TLS on 465) and `resend` uses `RESEND_API_KEY`. A selected transport whose settings are missing stops the app at startup.
- `MAIL_DIRECTORY` (default `var/mail`): where the `file` transport writes messages.
- `MAIL_FROM` (default `nestjs-boilerplate <no-reply@example.com>`): the default sender; a mail can override it.
- `MAIL_RETRY_ENABLED` (default `true`), `MAIL_RETRY_ATTEMPTS` (default `3`), `MAIL_RETRY_DELAY_MS` (default `1000`) and `MAIL_RETRY_MAX_DELAY_MS` (default `30000`): retries with exponential backoff for transient errors. Permanent errors, such as a refused recipient, are not retried.

On shutdown the module waits for in-flight sends and closes the transport, so keep `SHUTDOWN_HOOKS=true` and `app.enableShutdownHooks()` in `src/main.ts`. See the [NestJS mail docs](https://docs.nestjs.com/application/mail) for attachments, previews, DKIM, the other providers and custom transports.

## File storage

`StorageModule.forRoot()` is registered in `src/app.module.ts` from `src/config/storage.config.ts`. It is global and configures two disks: `private` (the default that `StorageDisk` resolves to) and `public` (injected with `@InjectDisk('public')`). `Storage` lists every disk for code that picks one by name.

- `STORAGE_DRIVER` (default `local`): `local` keeps files under `STORAGE_ROOT` (default `storage`), in `storage/public` and `storage/private`; `s3` uses AWS S3, Cloudflare R2, MinIO or another S3-compatible store.
- `APP_URL` (default `http://localhost:3000`): builds the public URL of the `public` disk (`/storage/public/...`) and the signed-URL route of the `private` disk (`/files`).
- `STORAGE_SIGNING_KEY`: HMAC key of at least 32 characters for signed private URLs. Production refuses to start without one; development falls back to a known constant, so set a real key before deploying.
- `S3_REGION`, `S3_ENDPOINT` (for R2, MinIO and other compatible stores), `S3_PUBLIC_BUCKET`, `S3_PRIVATE_BUCKET`, `S3_PUBLIC_URL` (a CDN in front of the public bucket) and `S3_FORCE_PATH_STYLE` configure the S3 disks. Credentials come from `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` and `AWS_SESSION_TOKEN`, or instance roles.

Uploads reach a disk with `uploadToDisk()`, passed as the `storage` option of `FileInterceptor()`; it detects the content type from the file's bytes and enforces the size limit before committing anything. Files are then read with `get()`, `getBuffer()` or `getText()`, and listed with `list()` or `listAll()`.

Signed downloads need a route that verifies them: add a controller that calls `serveSignedUrl(privateDisk, { req, res })` at the `APP_URL/files` path, and `serveFile()` for the public disk in development. In production a CDN serves the public bucket, so only the private route stays. See the [NestJS file storage docs](https://docs.nestjs.com/application/file-storage) for signed uploads, uploads straight to S3, validation and the production checklist.

## Events

The in-process event bus is registered globally in `src/app.module.ts` with the options from `src/config/event-emitter.config.ts`:

- `EVENT_EMITTER_WILDCARD` (default `true`): enables namespaced listener patterns such as `order.*` and `**`.
- `EVENT_EMITTER_DELIMITER` (default `.`): separates the segments of a namespaced event name.
- `EVENT_EMITTER_MAX_LISTENERS` (default `20`): listener limit before a memory-leak warning.
- `EVENT_EMITTER_VERBOSE_MEMORY_LEAK` (default `true`): name the event in that warning.

Inject `EventEmitter2` to publish an event and decorate a method with `@OnEvent('order.created')` to handle it. See the [NestJS events docs](https://docs.nestjs.com/application/events) for details.

## Logging

The built-in NestJS console logger is configured in `src/config/logger.config.ts` and enabled in `src/main.ts`:

- **Development/test (default):** colored text logs with timestamps for readability.
- **Production (`NODE_ENV=production`):** structured JSON logs (`json: true`) for log collectors such as AWS ECS, which natively ingests JSON logs. `colors` and `timestamp` stay at their defaults (`true`) in config but are ignored when JSON is enabled (JSON records carry their own timestamp).
- **Defaults:** `forceConsole: false`, `compact: false`, `maxArrayLength: 100`, `maxStringLength: 10000`, `sorted: false`, `depth: 5`, `showHidden: false`, `breakLength: Infinity`, `structuredParams: true`, `flattenParams: false`.
- **Redaction:** sensitive fields are masked at any depth by default (`password`, `secret`, `token`, `authorization`, `cookie`).

See the [NestJS logger docs](https://docs.nestjs.com/techniques/logger) for the available options.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in. `OBSERVE_SERVICE_ID` (default `nestjs-boilerplate`) names the service in the dashboard.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Quality and security

Every pull request targeting `dev` or `master`, and every push to either branch, runs [`.github/workflows/ci.yml`](./.github/workflows/ci.yml).

| Job                     | What it checks                                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Precheck                | Dependency review (high-severity vulnerabilities, license allow-list, OpenSSF Scorecard), advisory `npm audit`, Prettier, oxlint, `tsc` |
| Verify (Node 24 and 26) | Build, unit tests, and e2e tests; the Node 24 leg also produces coverage and the Sonar test execution reports                           |
| CodeQL                  | `javascript-typescript` and `actions` with the `security-and-quality` query suite, no build step                                        |
| SonarQube (OIDC)        | Secretless branch and PR analysis that reuses the coverage and test reports from `Verify` and evaluates the quality gate                |

Live dashboards:

- **CI:** [GitHub Actions](https://github.com/xVnDev/nestjs-boilerplate/actions/workflows/ci.yml)
- **CodeQL alerts:** [Security → Code scanning](https://github.com/xVnDev/nestjs-boilerplate/security/code-scanning)
- **Quality gate and coverage:** [SonarQube Cloud](https://sonarcloud.io/dashboard?id=xVnDev_nestjs-boilerplate)
- **Dependency updates:** [Dependabot](https://github.com/xVnDev/nestjs-boilerplate/security/dependabot)

The latest local run has **1113 unit tests** passing and **42 e2e tests** passing with **96 e2e tests skipped** because they need PostgreSQL, Redis and a JWT secret; CI enables those services and runs all of them. Coverage is **100% statements, lines and functions** and **91.66% branches**, against thresholds of 100% statements, 100% lines, 100% functions and 80% branches in `vitest.config.ts`. The latest SonarQube Cloud analysis reports a passing quality gate with **0 bugs, 0 vulnerabilities, and 0 code smells**.

`test/migrations.e2e-spec.ts` applies every migration to an empty schema and to rows written before the Phase 5 fields, checks the backfill and the new index, then reverts each one. It and `test/auth-store-contract.e2e-spec.ts` need PostgreSQL and are skipped when `DATABASE_ENABLED` is off, as are the other database-backed suites listed above.

Run the same checks before opening a pull request:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:cov
npm run test:e2e
npm run build
```

CodeQL and SonarQube run in CI only: SonarQube uses GitHub OIDC for a short-lived token, so no `SONAR_TOKEN` secret is stored. Fork pull requests skip the SonarQube job and the PR annotations because GitHub gives them a read-only token.

## Docker

The `Dockerfile` builds a multi-stage image with production dependencies only, runs as the non-root `1000:1000` user, and listens on port 3000.

```bash
docker build -t nestjs-boilerplate .
docker run --env-file .env -p 3000:3000 nestjs-boilerplate
```

Or use the included Compose file:

```bash
docker compose up --build
```

The container health check calls `GET /`, which answers without a database.

## Contributing

Read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request. Changes land through pull requests to `dev` or `master`, CI must be green, and commit messages follow [Conventional Commits](https://www.conventionalcommits.org/).

## Support

- **Questions and usage help:** open a [GitHub Discussion](https://github.com/xVnDev/nestjs-boilerplate/discussions).
- **Bugs and feature requests:** use the issue templates.
- **Security issues:** follow [SECURITY.md](./SECURITY.md); do not open a public issue.

## License

This project is [MIT licensed](./LICENSE).
