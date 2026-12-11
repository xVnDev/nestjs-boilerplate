<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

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
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Logging

The built-in NestJS console logger is configured in `src/config/logger.config.ts` and enabled in `src/main.ts`:

- **Development/test (default):** colored text logs with timestamps for readability.
- **Production (`NODE_ENV=production`):** structured JSON logs (`json: true`) for log collectors such as AWS ECS, which natively ingests JSON logs. `colors` and `timestamp` stay at their defaults (`true`) in config but are ignored when JSON is enabled (JSON records carry their own timestamp).
- **Defaults:** `forceConsole: false`, `compact: false`, `maxArrayLength: 100`, `maxStringLength: 10000`, `sorted: false`, `depth: 5`, `showHidden: false`, `breakLength: Infinity`, `structuredParams: true`, `flattenParams: false`.
- **Redaction:** sensitive fields are masked at any depth by default (`password`, `secret`, `token`, `authorization`, `cookie`).

See the [NestJS logger docs](https://docs.nestjs.com/techniques/logger) for the available options.

## CORS

Cross-origin requests are answered by `app.enableCors()` in `src/main.ts`, with the options from `src/config/cors.config.ts`, loaded in `src/app.module.ts`:

- `CORS_ENABLED` (default `true`): applies the policy; `false` answers without CORS headers.
- `CORS_ORIGINS` (default `*`): comma-separated origins allowed to call the API. Every entry must be a serialized origin such as `https://app.example.com`; an empty value allows none, and mixing `*` with explicit origins stops the app at startup.
- `CORS_CREDENTIALS` (default `false`): lets browsers send cookies and authorization headers on cross-origin requests. The wildcard cannot carry credentials, so it requires explicit `CORS_ORIGINS`.
- `CORS_METHODS` (default `GET,HEAD,PUT,PATCH,POST,DELETE`): methods advertised in the preflight response.
- `CORS_ALLOWED_HEADERS` and `CORS_EXPOSED_HEADERS` (empty by default): comma-separated header lists. Without an allow list, the middleware echoes the headers the browser asks for.
- `CORS_MAX_AGE` (default `86400`): seconds a browser may cache the preflight response.

CORS is a browser policy: other clients are not blocked by it. See the [NestJS CORS docs](https://docs.nestjs.com/security/cors) for the complete option list.

## CSRF protection

`app.enableCsrfProtection()` is called in `src/main.ts` with the options from `src/config/csrf.config.ts`, loaded in `src/app.module.ts`. A state-changing request (`POST`, `PUT`, `PATCH`, `DELETE`, ...) that a browser reports as cross-origin is rejected with a `403`; the check runs before middleware, body parsing, guards and handlers:

- `CSRF_ENABLED` (default `true`): turns the check on; `false` answers without it.
- `CSRF_TRUSTED_ORIGINS`: comma-separated origins that may send state-changing cross-origin requests, such as a separate admin front end. Each entry is a serialized origin like `https://admin.example.com`. Origins allowed by CORS are not trusted implicitly.
- `CSRF_EXCLUDE`: comma-separated routes that skip the check, such as `webhooks/github` for a webhook sender that sets an `Origin` header. Routes are matched exactly and declared without the global API prefix.

`GET`, `HEAD` and `OPTIONS` requests always pass, and clients that send neither `Sec-Fetch-Site` nor `Origin` - curl, servers, tests - are allowed. Behind a proxy that rewrites `Host`, preserve the original header or list the public origin in `CSRF_TRUSTED_ORIGINS`. See the [NestJS CSRF docs](https://docs.nestjs.com/security/csrf) for exclusions by method, trusted origins and token-based protection.

## Rate limiting

`ThrottlerModule.forRootAsync()` is registered in `src/app.module.ts` from `src/config/throttler.config.ts`, and `ThrottlerGuard` is bound app-wide as an `APP_GUARD`, so every route is limited per client:

- `THROTTLE_TTL_MS` (default `60000`): length of the window in milliseconds.
- `THROTTLE_LIMIT` (default `100`): requests a client may send per window.
- `THROTTLE_BLOCK_DURATION_MS` (default `60000`): how long a client stays blocked after exceeding the limit; `0` blocks only until the window ends.

A client over the limit gets `429 Too Many Requests`, with `X-RateLimit-Limit`, `X-RateLimit-Remaining` and `X-RateLimit-Reset` on every response and a `Retry-After` header once blocked. Override the limits on a controller or handler with `@Throttle({ default: { limit: 5, ttl: 60000 } })`, and skip one with `@SkipThrottle()`.

The default storage counts in memory, per process: with several instances each one keeps its own counters, so pass a shared `storage` (Redis, for example) to count them together. Clients are identified by IP address, so behind a proxy enable `trust proxy` on the HTTP adapter. See the [NestJS rate limiting docs](https://docs.nestjs.com/security/rate-limiting) for named throttlers.

## Events

The in-process event bus is registered globally in `src/app.module.ts` with the options from `src/config/event-emitter.config.ts`:

- `EVENT_EMITTER_WILDCARD` (default `true`): enables namespaced listener patterns such as `order.*` and `**`.
- `EVENT_EMITTER_DELIMITER` (default `.`): separates the segments of a namespaced event name.
- `EVENT_EMITTER_MAX_LISTENERS` (default `20`): listener limit before a memory-leak warning.
- `EVENT_EMITTER_VERBOSE_MEMORY_LEAK` (default `true`): name the event in that warning.

Inject `EventEmitter2` to publish an event and decorate a method with `@OnEvent('order.created')` to handle it. See the [NestJS events docs](https://docs.nestjs.com/application/events) for details.

## Caching

`CacheModule.registerAsync()` is registered globally in `src/app.module.ts` from `src/config/cache.config.ts`. It uses the in-memory store by default, so no service is needed to boot, and switches to Redis when `CACHE_REDIS_URL`, `REDIS_URL` or the shared `REDIS_*` settings are configured:

- `CACHE_NAMESPACE` (default `cache`): prefix of every key the store receives.
- `CACHE_TTL_MS` (default `60000`): default time to live in milliseconds; `0` keeps entries until they are removed or the store restarts.
- `CACHE_REDIS_URL`: optional Redis URL. When set, the in-memory store is replaced by one shared Redis instance that receives every write. Leave it empty to fall through to the URLs below, or use none of them for a per-instance in-memory cache.
- `REDIS_URL`: optional shared fallback. When `CACHE_REDIS_URL` is empty, the cache uses this URL instead.
- `CACHE_REDIS_READ_URLS`: optional comma-separated list of read-only replica URLs. Every read starts at the next healthy replica (round-robin), so hits spread evenly and each request reads from one replica. Without it, reads use the primary. Replicas are copies of the primary, so a miss is answered by the primary instead of walking every replica. Only an unreachable replica is skipped, for a 30-second cooldown. Writes, deletes and clears only ever reach the primary; replicas follow it through Redis replication.

The primary is resolved in this order: `CACHE_REDIS_URL` → `REDIS_URL` → a URL built from the shared settings (`REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_DB`, `REDIS_TLS`). The last step only applies when at least one of those variables is non-empty, so leaving them unset keeps the in-memory default; it builds `rediss://` when `REDIS_TLS=true` and includes the database in the path.

Configuring `CACHE_REDIS_READ_URLS` without any of those primary settings is a startup error, because there would be nowhere to send writes.

When Redis is unreachable, a read is logged and treated as a cache miss: the caller gets `undefined` instead of an exception, so the app keeps serving requests and repopulates the cache once Redis returns. Writes are dropped (and logged) in the same way. Point `CACHE_REDIS_URL` at the primary and `CACHE_REDIS_READ_URLS` at replicas so reads are spread without splitting writes.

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
- `DATABASE_LOGGING` (default `false`): logs the SQL TypeORM runs.
- `DATABASE_RETRY_ATTEMPTS` (default `10`) and `DATABASE_RETRY_DELAY_MS` (default `3000`): connection retry policy.

The primary is resolved from `DATABASE_URL` first, then from the discrete settings, so read replicas work with either form. TypeORM picks a replica at random for each read query instead of round-robin, and it does not fall back to the primary when that replica fails: remove a failing replica from `DATABASE_READ_URLS`, or use a `master` query runner for the reads that must not fail.

Entities registered with `TypeOrmModule.forFeature([Entity])` are loaded automatically, and repositories are injected with `@InjectRepository(Entity)`. Inject `DataSource` or `EntityManager` for transactions and queries that bypass a repository. See the [NestJS TypeORM docs](https://docs.nestjs.com/data/typeorm) for entities, relations and migrations.

## Authentication and authorization

Sign-in, sessions, emailed links and permissions come from `@nestjs/authentication` and `@nestjs/authorization`. `AuthStackModule` in `src/modules/auth/auth-stack.module.ts` registers them, and `src/app.module.ts` loads it with `ConditionalModule.registerWhen()` under the same `DATABASE_ENABLED` condition as TypeORM, so the app and its tests boot without a database. With it on, sessions, refresh tokens, email tokens and accounts live in PostgreSQL, through the entities in `src/modules/auth/entities` and the migration in `src/typeorm/migrations`; run `npm run migration:run` before starting the app and `npm run migration:generate -- src/typeorm/migrations/Name` after changing an entity.

Web clients sign in with an `HttpOnly` session cookie, `__Host-sid` on HTTPS and `sid` otherwise; mobile and API clients exchange credentials for a JWT access token and a rotating refresh token. The package sets both credential providers, at order 0 (`SessionAuth`) and 1 (`JwtAuth`). Verification and reset mail link to `APP_URL` plus the configured page path, and that page posts the token back to the API.

| Method | Path                        | Access        |
| ------ | --------------------------- | ------------- |
| POST   | `/auth/sign-up`             | public        |
| POST   | `/auth/sign-in`             | public        |
| POST   | `/auth/sign-out`            | public        |
| POST   | `/auth/sign-out-everywhere` | authenticated |
| GET    | `/auth/sessions`            | authenticated |
| DELETE | `/auth/sessions/:id`        | authenticated |
| POST   | `/auth/token`               | public        |
| POST   | `/auth/token/refresh`       | public        |
| POST   | `/auth/token/revoke`        | public        |
| POST   | `/auth/email/verify`        | public        |
| POST   | `/auth/email/verification`  | authenticated |
| POST   | `/auth/password/forgot`     | public        |
| POST   | `/auth/password/reset`      | public        |
| GET    | `/me`                       | authenticated |
| GET    | `/users`                    | staff, admin  |
| GET    | `/users/:id`                | owner, staff  |
| PATCH  | `/users/:id/roles`          | admin         |

Authorization is default-deny: every handler needs `@Can(Policy, 'ability')` from `@nestjs/authorization`, `@Can.Anyone()` for a signed-in user without a specific permission, or `@Public()` for a guest route. `UserPolicy` in `src/modules/users/users.policy.ts` answers the account checks, and its `before()` lets an administrator through every one of them.

The auth routes carry their own rate limits next to the app-wide throttler: sign-up allows 10 attempts an hour, sign-in and token issuance 30 per 15 minutes, and token refresh and password reset 10 per 15 minutes. A second, `account` throttler counts by `${email}|${ip}` where a body carries an email. The default storage counts in memory, per process.

- `JWT_SECRET`: signing key for access tokens, at least 32 bytes (`openssl rand -base64 32`). Required once the stack loads.
- `AUTH_JWT_ISSUER` (default `APP_URL`), `AUTH_JWT_AUDIENCE` (default `nestjs-boilerplate`): access-token claims.
- `AUTH_ACCESS_TOKEN_TTL` (default `15m`), `AUTH_REFRESH_TOKEN_TTL` (default `30d`), `AUTH_REFRESH_TOKEN_ABSOLUTE_TTL` (default `90d`): token lifetimes.
- `AUTH_SESSION_ABSOLUTE_TTL` (default `7d`), `AUTH_SESSION_IDLE_TTL` (default `1d`), `AUTH_SESSION_TOUCH_INTERVAL` (default `1m`): session lifetimes and how often activity is written.
- `AUTH_SESSION_COOKIE_NAME` (default `__Host-sid` or `sid`), `AUTH_SESSION_COOKIE_SECURE` (default `true`), `AUTH_SESSION_COOKIE_SAME_SITE` (default `lax`): session cookie. Set `secure` to `false` only for plain HTTP on a host other than localhost.
- `AUTH_EMAIL_VERIFICATION_PATH` (default `/verify-email`), `AUTH_PASSWORD_RESET_PATH` (default `/reset-password`): pages the mailed links point at.
- `AUTH_PASSWORD_LOG_N` (default `17`): scrypt cost, log2 of N. Lower it only in tests.
- `AUTH_ALLOW_IN_MEMORY_STORAGE` (default `false`): lets production boot on in-memory auth storage. Never enable it there.

Templates for the two mails live in `src/mail/templates`, and `CSRF_TRUSTED_ORIGINS` also decides which origins may use the session cookie. See the [NestJS authentication](https://docs.nestjs.com/security/authentication) and [authorization](https://docs.nestjs.com/security/authorization) docs for the package API.

## Queues

BullMQ runs background jobs on Redis. The root configuration is registered globally in `src/app.module.ts` from `src/config/queue.config.ts`, but stays off until `QUEUE_ENABLED=true` so the app boots - and the tests run - without a Redis instance:

- `QUEUE_ENABLED` (default `false`): registers the BullMQ root configuration.
- `QUEUE_PREFIX` (default `nestjs-boilerplate`): namespace of the keys BullMQ writes to Redis.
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
- `I18N_SUPPORTED_LOCALES` (default `en,pl`): comma-separated locale tags the app answers in. Regions resolve to their base language, so `pl-PL` becomes `pl`.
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

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
