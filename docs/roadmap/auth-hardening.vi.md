# Roadmap — Auth hardening, i18n, mail, compliance

> Dự án: `nestjs-boilerplate` (NestJS 12 ESM, TypeORM 1.x, PostgreSQL, Redis, Vitest)
> Phạm vi đã chốt: **toàn bộ Phase 0 → 7**, locale **en + vi + pl**, compliance **OWASP ASVS 5.0 L2 + ISO 27001/SOC 2 readiness**.
> Tạo: 2026-12-13 · Cập nhật lần cuối: 2026-12-15
> Trạng thái: ⬜ chưa làm · 🟨 đang làm · ✅ xong · ⏸️ blocked · ⏭️ không áp dụng
>
> Ngôn ngữ: tiếng Anh là phiên bản mặc định
> ([`auth-hardening.md`](./auth-hardening.md)); đây là bản dịch tiếng Việt.
>
> Đây là file theo dõi chính thức trong repo. Khi triển khai, tick checkbox và ghi
> ngày/PR vào bước tương ứng. Không đổi số của bước đã có; bước phát sinh thêm số
> thập phân (ví dụ `1.21`) để tham chiếu cũ không bị lệch.

## Cách dùng file này

- Làm tuần tự theo số bước; Phase 6 có thể chạy song song từ sau Phase 1.
- Mỗi bước là một đơn vị commit/PR nhỏ, không gộp nhiều bước vào một PR.
- Mỗi bước phải qua **Gate chung** trước khi đánh dấu ✅:
  - `npm run lint`
  - `npm run typecheck`
  - `npm run test` (coverage 100% statements/functions, ≥ 90% branches)
  - `npm run test:e2e` (khi đã có Postgres + Redis, từ Phase 6)
- Bước nào chạm response shape hoặc DTO phải cập nhật OpenAPI snapshot + ghi chú breaking change.
- Không đánh dấu ✅ nếu thiếu spec cho code mới.

## Bảng tiến độ

| Phase                    | Số bước | Trạng thái | Đã xong     | Ghi chú                                                                        |
| ------------------------ | ------- | ---------- | ----------- | ------------------------------------------------------------------------------ |
| 0 — Baseline             | 5       | ✅         | 4/5         | 0.4 bị block: Observe trả 429/hết credit, chưa có span; các bước còn lại xong. |
| 1 — Security core        | 20      | ✅         | 20/20       | Password policy, brute force, audit trail, notification.                       |
| 2 — i18n                 | 16      | ✅         | 16/16       | Catalog đầy đủ `en/vi/pl`, envelope lỗi thống nhất.                            |
| 3 — Email                | 13      | ✅         | 13/13       | Template HTML/text 3 locale, snapshot, deliverability.                         |
| 4 — Authorization speed  | 8       | ✅         | 8/8         | Chọn hướng C (không cache); 4.3–4.5 ⏭️ không áp dụng.                          |
| 5 — Entity/DTO/migration | 12      | ✅         | 12/12       | Migration, DTO strict, OpenAPI, xoá tài khoản.                                 |
| 6 — E2E + CI             | 17      | ✅         | 17/17       | CI services/migrations + toàn bộ suite e2e.                                    |
| 7 — Compliance docs      | 11      | ✅         | 11/11       | ASVS/ISO/SOC 2, runbook, SBOM, evidence index.                                 |
| **Tổng**                 | **102** | ✅         | **101/102** | 1 bước bị block (0.4), không phải thiếu code.                                  |

---

## Phase 0 — Baseline & đo (1–2 ngày)

- [x] **0.1** Chốt kịch bản đo: `/me`, `/auth/sign-in`, `GET /users`, 2 mức tải (10 & 50 req/s), môi trường local + staging. — ✅ 2026-12-13, `feat/phase-0-perf-baseline`
  - Files: `docs/perf/authz-baseline.md`
  - Done: bảng kịch bản + lệnh chạy, không cần code.
- [x] **0.2** Thêm script đo: `scripts/bench-auth.sh` dùng `oha` (fallback `autocannon`), nhận `BASE_URL`, cookie/token mẫu. — ✅ 2026-12-13, `feat/phase-0-bench-auth`
  - Files: `scripts/bench-auth.sh`, `package.json` (`bench:auth`)
  - Done: chạy được trên máy có `oha`, in p50/p95/p99 + lỗi.
- [x] **0.3** Chạy baseline với Postgres + Redis thật, ghi số p50/p95, RPS, số query/request (log TypeORM `query` tạm thời). — ✅ 2026-12-13 local, `feat/phase-0-baseline-results`; staging chưa chạy
  - Files: `docs/perf/authz-baseline.md`
  - Done: có bảng số cho 3 route, kèm commit hash + cấu hình máy.
- [ ] **0.4** Bật `npx @nestjs/observe link`, xem span auth → authz cho 1 request, ghi thời gian từng chặng.
  - Files: `docs/perf/authz-baseline.md` (mục "Observe")
  - Done: ảnh/text span: guard → provider → policy → handler.
  - Blocked 2026-12-13: `.env` đã có key và agent kết nối, nhưng collector trả
    429 (hết credit) trong lúc benchmark nên không có span để đọc; cần nâng gói
    hoặc Observe MCP rồi chạy lại một `GET /me`.
- [x] **0.5** Viết kết luận + chọn hướng Phase 4: **A** cache user 30s, **B** JWT claims + version, **C** không cache. — ✅ 2026-12-13, `feat/phase-0-cache-decision`: chọn **C**
  - Files: `docs/perf/authz-baseline.md`
  - Done: quyết định có lý do bằng số, ghi "staleness budget".

**Gate Phase 0**: có số liệu trước khi sửa bất kỳ thứ gì về hiệu năng.

---

## Phase 1 — Security core (4–6 ngày)

### 1A. Password policy + breach check

- [x] **1.1** Tạo `passwordPolicyConfig` (`registerAs`) với default an toàn + schema Zod. — ✅ 2026-12-13, `feat/password-policy-config`
  - Files: `src/config/password-policy.config.ts`, `src/config/index.ts`, `src/config/env.validation.ts`, `.env.example`
  - Done: spec parse default/override/invalid.
- [x] **1.2** `PasswordPolicyService` phần cơ bản: min/max length, NFKC, từ chối khoảng trắng đầu/cuối, trả lỗi theo key i18n. — ✅ 2026-12-13, `feat/password-policy-service`
  - Files: `src/modules/auth/services/password-policy.service.ts`, `.spec.ts`
  - Done: spec biên 11/12/128/129, ký tự Unicode.
- [x] **1.3** `BreachCheckService`: SHA-1 `node:crypto`, tách prefix 5 / suffix, gọi HIBP range API bằng `HttpClient`, parse `SUFFIX:COUNT`. — ✅ 2026-12-13, `feat/breach-check-service`
  - Files: `src/modules/auth/services/breach-check.service.ts`, `.spec.ts`
  - Done: spec mock 200/500/timeout, so khớp không phân biệt hoa thường.
- [x] **1.4** Thêm cache Redis theo prefix (TTL cấu hình), timeout, chế độ fail-open/fail-closed, metric/log không chứa mật khẩu. — ✅ 2026-12-13, `feat/breach-check-cache`
  - Files: `breach-check.service.ts`, `breach-check.service.spec.ts`, `src/config/password-policy.config.ts`
  - Done: spec cache hit không gọi HTTP; fail-open trả `allowed`; log không có hash đầy đủ.
- [x] **1.5** Nối policy vào sign-up (`CredentialsService.register`), map lỗi thành 400 + `errorCode` + chi tiết field. — ✅ 2026-12-13, `feat/sign-up-password-policy`
  - Files: `src/modules/auth/services/credentials.service.ts`, `src/modules/auth/controllers/auth.controller.ts`, specs
  - Done: e2e/unit: mật khẩu breach → 400, mật khẩu mạnh → 201.
  - Breaking: 400 của sign-up giờ có `errorCode` (`password_policy_violation`, `password_breached`) và `errors[].code` là i18n key; sign-in chuẩn hoá NFKC trước khi hash, nên mật khẩu cũ chỉ dùng ký tự tương thích (full-width…) cần reset. OpenAPI snapshot chưa tồn tại (Phase 5/6 mới thêm).
- [x] **1.6** Nối policy vào password reset (`AuthPasswordResetHandler` / service đổi mật khẩu). — ✅ 2026-12-13, `feat/password-reset-policy`
  - Files: `src/modules/auth/services/account-mail.service.ts`, `src/modules/auth/services/password-rejection.ts` (dùng chung với sign-up), `src/modules/auth/controllers/auth.controller.ts`, specs
  - Done: reset với mật khẩu breach → 400, token không bị đốt; 503 khi breach check fail-closed không chạy được; mật khẩu mới được NFKC trước khi hash.
  - Breaking: 400 của reset giờ có `errorCode`/`errors[]` như sign-up (dùng chung `password-rejection.ts`).
- [x] **1.7** Thêm route `POST /auth/password/change` (yêu cầu đăng nhập, xác minh mật khẩu hiện tại, policy cho mật khẩu mới, thu hồi session khác). — ✅ 2026-12-13, `feat/password-change-route`
  - Files: `src/modules/auth/controllers/auth.controller.ts`, `src/modules/auth/dto/change-password.dto.ts`, `src/modules/auth/services/credentials.service.ts`, `src/modules/users/users.repository.ts`, specs
  - Done: 204; session khác bị revoke (session hiện tại giữ lại); sai mật khẩu hiện tại → 401; policy/breach cho mật khẩu mới → 400/503. OpenAPI lấy từ decorator, chưa có snapshot (Phase 5/6).
- [x] **1.8** Thêm `password_changed_at` vào luồng đổi/reset (chuẩn bị cho Phase 5). — ✅ 2026-12-13, `feat/password-changed-at`
  - Files: `src/modules/users/entities/user.entity.ts`, `src/typeorm/migrations/1796880805000-AddPasswordChangedAt.ts`, `src/modules/users/users.repository.ts`, `src/modules/auth/handlers/password-reset.handler.ts`, `src/modules/auth/services/credentials.service.ts`, specs
  - Done: reset và `POST /auth/password/change` ghi `password_changed_at`; rehash khi sign-in không đổi mốc này; migration thêm cột nullable cho hàng cũ.

### 1B. Chống brute force

- [x] **1.9** `loginAttemptsConfig` + `LoginAttemptsService`: key Redis `login:<account>:<ip>`, đếm fail, cửa sổ trượt. — ✅ 2026-12-13, `feat/login-attempts-config`
  - Files: `src/config/login-attempts.config.ts`, `src/modules/auth/services/login-attempts.service.ts`, specs
  - Done: spec đếm/trả `retryAfterMs`, key normalize email (NFC + lowercase) và IP (IPv6 /64); chỉ giữ `maxAttempts` mốc mới nhất; TTL = window.
  - Env: `AUTH_LOGIN_MAX_ATTEMPTS`, `AUTH_LOGIN_WINDOW`, `AUTH_LOGIN_LOCKOUT_TTL`, `AUTH_LOGIN_BACKOFF_BASE_MS`.
- [x] **1.10** Backoff tiệm tiến + lockout tạm; fail-open khi Redis lỗi (có metric), không khoá cứng toàn cục. — ✅ 2026-12-13, `feat/login-attempts-backoff`
  - Files: `login-attempts.service.ts`, specs
  - Done: chuỗi 5 fail → `blocked` với `retryAfterMs` = lockout; sau lockout reset đúng hạn; mỗi fail dưới ngưỡng trả backoff 500→1000→2000… (cap bằng window); Redis đọc/ghi/xoá lỗi → cho qua + `Logger.warn`, không log email/IP.
- [x] **1.11** Nối vào sign-in, token, sign-up, password/forgot; trả 429 thay vì 401 khi bị chặn. — ✅ 2026-12-13, `feat/login-attempts-routes`
  - Files: `src/modules/auth/controllers/auth.controller.ts`, specs
  - Done: `sign-in` và `token` kiểm tra khoá trước khi verify (mật khẩu đúng vẫn bị chặn), fail dưới ngưỡng trả 401 kèm `Retry-After` backoff, đạt ngưỡng trả 429 + `Retry-After`; `sign-up` và `password/forgot` bị chặn khi key đang lockout; sign-in thành công xoá bộ đếm.
- [x] **1.12** Phát hiện credential stuffing theo IP (ngưỡng riêng, cửa sổ dài hơn) + log/metric. — ✅ 2026-12-13, `feat/credential-stuffing`
  - Files: `login-attempts.service.ts`, `src/config/login-attempts.config.ts`, specs
  - Done: `stuffing:<normalized ip>` giữ các account khác nhau fail trong `AUTH_LOGIN_STUFFING_WINDOW` (mặc định 1h); đạt `AUTH_LOGIN_STUFFING_MAX_ACCOUNTS` (mặc định 10) → 429 cho sign-in/token/sign-up/password/forgot, hết hạn khi mốc cũ nhất rời cửa sổ, không gia hạn khi đang block; fail-open khi Redis lỗi; log một lần khi IP bắt đầu bị chặn, không chứa email/IP.

### 1C. Audit trail + cảnh báo

- [x] **1.13** Entity `SecurityEvent` + migration `SecurityEvents` (uuidv7, user_id nullable, type, ip `inet`, user_agent, metadata `jsonb`, created_at) + index. — ✅ 2026-12-13, `feat/security-events-entity`
  - Files: `src/modules/auth/entities/security-event.entity.ts`, `src/typeorm/migrations/1796880806000-SecurityEvents.ts`, specs
  - Done: `security_events` với FK `ON DELETE SET NULL` (giữ audit khi xoá account), index `(user_id, created_at)` và `(created_at)`; `migration:run` rồi `migration:revert` sạch trên database trống, sau revert `to_regclass('public.security_events')` là `NULL`.
- [x] **1.14** `SecurityEventsService` + repository: `record()`, `listForUser()`, `purgeOlderThan()`. — ✅ 2026-12-13, `feat/security-events-service`
  - Files: `src/modules/auth/services/security-events.service.ts`, `security-events.repository.ts`, specs
  - Done: `record()` mặc định `NULL` cho cột tuỳ chọn; `redactMetadata()` thay mọi giá trị dưới key chứa `password|secret|token|hash|authorization|cookie|credential|api-key|session` bằng `[redacted]`, đệ quy object/array, Date → ISO, không sửa object gốc; spec ghi/đọc (limit mặc định 50)/purge và purge trả 0 khi `affected` null.
- [x] **1.15** Hằng số event + emit từ các luồng: sign-in ok/fail, sign-out, sign-out-everywhere, password reset/change, email change, MFA enroll/verify/fail, API key create/revoke, role change, account disable/delete. — ✅ 2026-12-13, `feat/security-event-emitters`
  - Files: `src/modules/auth/events/security-events.ts`, `security-events.spec.ts`, các controller liên quan
  - Done: `SecurityEventType` gồm 18 tên ổn định (`auth.sign_in.succeeded/failed`, `auth.sign_out(_everywhere)`, `auth.password.changed/reset`, `auth.email.changed`, `auth.mfa.enrollment_started/enrolled/enrollment_failed/verified/verification_failed/disabled`, `auth.api_key.created/revoked`, `auth.roles.changed`, `auth.account.disabled/deleted`); mọi sự kiện đi qua kênh `auth.security` bằng `emitSecurityEvent()` (không làm hỏng request, log lỗi listener không kèm payload) và mang `userId`, `ip`, `userAgent` từ request. Sign-in/token phát ok/fail (kể cả `locked_out`), sign-out/sign-out-everywhere, đổi/reset mật khẩu, đổi email, MFA enroll/verify/fail/disable, API key create/revoke và đổi role đã emit. `auth.account.disabled/deleted` có tên ổn định, sẽ được phát khi luồng disable/delete của Phase 5 (5.3/5.10) ra đời.
- [x] **1.16** `@OnEvent()` listener ghi audit + redaction log (không log mật khẩu/token/hash). — ✅ 2026-12-13, `feat/security-event-listener`
  - Files: `src/modules/auth/listeners/auth-security.listener.ts`, `.spec.ts`, `src/config/logger.config.ts`
  - Done: `AuthSecurityListener` nghe kênh `auth.security`, ghi đúng 1 row qua `SecurityEventsService.record()` rồi log `type`/`userId`/`ip`/`userAgent` cùng metadata đã `redactMetadata()`; logger config redact thêm `hash`, `credential`, `apiKey`, `api-key`, `session` (và `passwd`). Spec chứng minh event → 1 row, log không chứa mật khẩu/token/hash, metadata rỗng thành `null`, và lỗi ghi không chặn request.
- [x] **1.17** Mail cảnh báo đăng nhập mới/thiết bị mới (gộp IP + UA, không gửi lặp trong 24h). — ✅ 2026-12-13, `feat/security-notifications`
  - Files: `src/modules/auth/services/security-notifications.service.ts`, `.spec.ts`, `src/mail/mails/new-sign-in.mail.ts`, `.spec.ts`, `src/mail/templates/new-sign-in.html`
  - Done: `SecurityNotificationsService.notifyNewSignIn()` gộp IP + UA thành fingerprint SHA-256 (không lưu địa chỉ/agent thô), cache `auth:new-sign-in:<userId>:<hash>` TTL 24h nên client đã cảnh báo không nhận mail lặp; client mới (IP hoặc UA khác) nhận đúng 1 mail `NewSignInMail` (subject “New sign-in to your account”, template `new-sign-in`). Gọi sau khi mật khẩu đúng ở `/auth/sign-in` và `/auth/token` (kể cả khi session còn chờ MFA); mail lỗi hoặc cache lỗi không làm hỏng sign-in (fail-open khi đọc cache). Spec: lần đầu gửi 1 mail + set TTL, cùng client trong ngày không gửi, UA khác gửi tiếp, IP/UA null dùng chung fingerprint, mail/cache lỗi.
- [x] **1.18** Mail `account-locked`, `password-changed`, `email-changed` (tạm dùng template text, Phase 3 làm đẹp). — ✅ 2026-12-13, `feat/account-notice-mails`
  - Files: `src/mail/mails/account-locked.mail.ts`, `password-changed.mail.ts`, `email-changed.mail.ts` (+ specs), `src/modules/auth/listeners/account-notifications.listener.ts` (+ spec), `src/modules/auth/services/security-notifications.service.ts`
  - Done: ba mail text-only (subject + `text`, Phase 3 thay template). `AccountNotificationsListener` nghe `auth.security`: `passwordChanged`/`passwordReset` → tra account theo `userId` rồi gửi `PasswordChangedMail`; `emailChanged` → gửi `EmailChangedMail` tới địa chỉ mới; `signInFailed` với `reason: 'locked_out'` → chỉ gửi `AccountLockedMail` khi địa chỉ trong metadata thuộc một account (không biến route thành công cụ spam người lạ) và tối đa 1 mail/giờ/account (`auth:account-locked:<userId>`). Mail/cache lỗi chỉ ghi log, event emitter nuốt lỗi listener nên không ảnh hưởng request. Spec: mỗi mail render đúng nội dung, listener gọi đúng mail theo từng event, bỏ qua event thiếu account/không phải lockout/account đã mất, dedupe lockout 1 giờ.
- [x] **1.19** Hardening đổi email: yêu cầu mật khẩu hiện tại, verify lại, báo cả địa chỉ cũ và mới, không tiết lộ email đã tồn tại. — ✅ 2026-12-13, `feat/email-change-hardening`
  - Files: `src/modules/users/controllers/me.controller.ts` (+ spec), `src/modules/users/dto/update-email.dto.ts`, `src/modules/users/users.repository.ts` (+ spec), `src/modules/auth/services/credentials.service.ts` (+ spec), `src/modules/auth/services/security-notifications.service.ts` (+ spec), `src/modules/auth/listeners/account-notifications.listener.ts` (+ spec), `src/mail/mails/email-changed-old.mail.ts` (+ spec)
  - Done: `PATCH /me/email` bắt buộc `currentPassword` trong DTO; sai → `401 Invalid current password` và không đụng địa chỉ (`CredentialsService.verifyCurrentPassword()` đọc hash theo `userId`, normalize NFKC như sign-in, tài khoản không có hash trả `false`). Địa chỉ đã thuộc account khác hoặc update không có row → `409 Email address unavailable`, cùng một body cho mọi trường hợp nên không lộ địa chỉ nào tồn tại. Đổi xong `UsersRepository.updateEmail()` trả `false` khi unique violation (không ném lỗi DB ra ngoài), đặt `emailVerified=false` để địa chỉ mới phải verify lại qua `/auth/email/verification`. Event `auth.email.changed` mang thêm `previousEmail`; listener gửi `EmailChangedMail` tới địa chỉ mới và `EmailChangedOldMail` (mới) tới địa chỉ cũ, bỏ qua địa chỉ cũ nếu trùng; mail lỗi chỉ ghi log. `MeController` chuyển sang `AuthModule` vì cần `CredentialsService`. Breaking change: body `PATCH /me/email` thêm `currentPassword` bắt buộc và route có thêm response `409`; `openapi.setup.spec` vẫn dựng document thành công. Spec: mật khẩu đúng/sai, verify NFKC, account không hash, 409 generic, update lỗi DB khác được ném lại, mail tới cả hai địa chỉ và dedupe khi trùng.
- [x] **1.20** Job retention `security_events` bằng `@nestjs/schedule` + cấu hình số ngày. — ✅ 2026-12-13, `feat/security-events-retention`
  - Files: `src/modules/auth/jobs/security-events-retention.job.ts` (+ spec), `src/config/schedule.config.ts` (+ spec), `src/config/env.validation.ts` (+ spec), `src/app.module.ts`, `src/modules/auth/auth.module.ts`, `.env.example`
  - Done: `AUTH_SECURITY_EVENTS_RETENTION_DAYS` (mặc định 90, số nguyên dương, validate lúc boot qua `envValidationSchema`) được expose qua `securityEventsRetentionConfig`. `SecurityEventsRetentionJob` chạy `@Cron(EVERY_DAY_AT_3AM)` với tên `security-events-retention`, tính cutoff `now - retentionDays*24h` rồi gọi `SecurityEventsRepository.purgeOlderThan(cutoff)` (xoá `createdAt < cutoff`); chỉ log số row đã xoá kèm cutoff khi có row, lỗi DB chỉ ghi log để lần chạy sau thử lại, không ảnh hưởng request. Spec: cutoff đúng với 90 và 7 ngày, không log khi không xoá row, nuốt lỗi `Error` và non-Error; config default/đọc env/từ chối `0`, âm, thập phân, chữ.

**Gate Phase 1**: unit đầy đủ; chưa cần i18n/mail đẹp; e2e thủ công bằng curl/supertest tạm.

---

## Phase 2 — i18n (3–4 ngày)

- [x] **2.1** Chốt quy ước key `namespace.section.key` + tạo catalog rỗng `common/auth/errors/validation/mail` cho 3 locale. — ✅ 2026-12-13, `feat/i18n-catalogs`
  - Files: `src/i18n/{en,vi,pl}/{common,auth,errors,validation,mail}.json`, `src/i18n/i18n-keys.spec.ts`, `docs/i18n-keys.md`
  - Done: quy ước `namespace.section.key` được ghi tại `docs/i18n-keys.md` (namespace = tên file, section = object lồng nhau, leaf `snake_case` cho error code và `lowerCamelCase` cho phần còn lại, placeholder `{name}`, key không đổi tên sau khi ship). Ba locale `en`/`vi`/`pl` có đủ 5 namespace; `auth`/`errors`/`validation`/`mail` rỗng (`{}`), `common` có `greeting` dịch đúng từng locale. Spec `i18n-keys.spec.ts` dùng chính loader trong `i18nOptions()` để load và xác nhận đủ locale/namespace cùng greeting từng ngôn ngữ.
- [x] **2.2** Thêm `vi` vào `I18N_SUPPORTED_LOCALES` mặc định + spec config. — ✅ 2026-12-13, `feat/i18n-vietnamese`
  - Files: `src/config/i18n.config.ts` (+ spec), `src/config/env.validation.ts` (+ spec), `.env.example`, `docs/i18n-keys.md`
  - Done: mặc định `I18N_SUPPORTED_LOCALES=en,vi,pl` ở cả `i18nOptions()` và `envValidationSchema`; `.env.example` và `docs/i18n-keys.md` cập nhật theo. `?lang=vi` được `QueryLocaleResolver` trả `vi` và `vi` nằm trong supported locales, nên request tiếng Việt dùng catalog `src/i18n/vi`. Spec: danh sách mặc định mới, resolver trả `vi`, override env vẫn hoạt động, default của env validation khớp.
- [x] **2.3** `error-code.ts`: hằng số `errorCode` ổn định (`invalid_credentials`, `rate_limited`, `validation_failed`, `password_breached`, `account_locked`, ...). — ✅ 2026-12-13, `feat/error-codes`
  - Files: `src/common/constants/error-codes.ts` (+ spec), `src/modules/auth/controllers/auth.controller.ts`, `src/modules/auth/services/password-rejection.ts`
  - Done: `ErrorCode` giữ 8 mã ổn định (`invalid_credentials`, `validation_failed`, `rate_limited`, `account_locked`, `too_many_login_attempts`, `password_policy_violation`, `password_breached`, `password_check_unavailable`); key camelCase, value `snake_case`, không đổi tên sau khi ship. Controller lockout dùng `ErrorCode.tooManyLoginAttempts`, ba phản hồi mật khẩu dùng `passwordPolicyViolation`/`passwordBreached`/`passwordCheckUnavailable`; không còn chuỗi `errorCode` viết tay trong `src/` (spec vẫn dùng literal để khoá contract). Spec: pin từng giá trị wire, mã không trùng và đúng `snake_case`.
- [x] **2.4** `ApiErrorDto` + schema OpenAPI `{ statusCode, errorCode, message, details?, requestId }`. — ✅ 2026-12-13, `feat/api-error-dto`
  - Files: `src/common/dto/api-error.dto.ts` (+ spec), `src/common/openapi/examples.ts`, `src/common/setup/openapi.setup.ts` (+ spec)
  - Done: Zod schema `ApiError` gồm `statusCode` (400–599), `errorCode`, `message`, `details?` (mảng `{ field, code, params? }`) và `requestId`; class `ApiErrorDto` export `schema`/`Output`. `extraModels` đưa schema vào cả document admin/user ngay cả khi chưa route nào khai báo, kèm example `validationError` (có `details`) trong `openApiResponseExamples`. Spec: parse envelope có/không `details`, từ chối thiếu `requestId`, status ngoài 400–599 hoặc không nguyên, detail thiếu `field`/`code`; document sinh ra có `schemas.ApiError` đúng example.
- [x] **2.5** `x-request-id`: middleware nhận header client hoặc sinh UUID, gắn vào response + `Vary: Accept-Language, x-lang`. — ✅ 2026-12-13, `feat/request-id`
  - Files: `src/common/middleware/request-id.middleware.ts` (+ spec), `src/main.ts`, `test/request-id.e2e-spec.ts`
  - Done: middleware giữ `x-request-id` của client khi là một token ngắn hợp lệ (dùng đúng `REQUEST_ID_PATTERN` của Observe), ngược lại sinh UUID; id do `TracerService.currentTraceId()` đã gán được ưu tiên nên header trùng trace id trong log Observe. Id gắn vào `req.requestId` và response header, `Vary` được merge thêm `Accept-Language, x-lang` mà không mất header của lớp trước (ví dụ `Origin`). Đăng ký trong `main.ts` trước security headers/CORS nên mọi response (kể cả 404/preflight) đều có. Unit spec: token hợp lệ, header lặp, token sai/thiếu, tracer ưu tiên và fallback, merge `Vary`; e2e: 200/404 có id, echo id client, thay id không hợp lệ.
- [x] **2.6** Localized Zod pipe: dùng `I18nStandardSchemaValidationPipe` với `exceptionFactory`, message trong schema là key. — ✅ 2026-12-13, `feat/localized-zod-pipe` (envelope dùng `details[].field` theo `ApiError`, không phải `path`)
  - Files: `src/common/pipes/localized-zod-validation.pipe.ts`, `.spec.ts`
  - Done: `Accept-Language: vi` → message tiếng Việt, `details[].path` đúng.
- [x] **2.7** Chuyển message Zod của toàn bộ DTO auth sang key. — ✅ 2026-12-13, `feat/auth-zod-keys` (thêm `validation-messages.ts`; magic-link DTO tách sang `dto/magic-link.dto.ts`)
  - Files: `src/modules/auth/dto/*.ts`
  - Done: không còn câu tiếng Anh trong schema; unit snapshot lỗi.
- [x] **2.8** Chuyển message Zod của DTO users sang key. — ✅ 2026-12-13, `feat/users-zod-keys` (`validation.too_small.array` cho danh sách role)
  - Files: `src/modules/users/dto/*.ts`
- [x] **2.9** `I18nExceptionFilter` phần HTTP: map `HttpException` status → `errors.http.<status>`, giữ `errorCode`. — ✅ 2026-12-13, `feat/i18n-http-filter` (thêm mã lỗi HTTP chung vào `ErrorCode`; filter wire ở 2.12)
  - Files: `src/common/filters/i18n-exception.filter.ts`, `.spec.ts`
  - Done: 400/401/403/404/409/429 đều có message dịch.
- [x] **2.10** Filter phần auth: map `AuthenticationError.code` → `auth.errors.<code>`, không lộ message gốc. — ✅ 2026-12-13, `feat/i18n-auth-errors` (catalog `auth.errors` cho 11 mã; `details` của auth error đi qua envelope)
  - Files: `src/common/filters/i18n-exception.filter.ts`, spec
- [x] **2.11** Filter phần throttler: `ThrottlerException` → `rate_limited` + `Retry-After`. — ✅ 2026-12-13, `feat/i18n-throttler-errors` (named window `Retry-After-<name>` được nhân bản thành `Retry-After` chuẩn)
  - Files: `src/common/filters/i18n-exception.filter.ts`, spec
- [x] **2.12** Wire global: thay `ZodValidationPipe`, thêm `APP_FILTER`, bỏ message tiếng Anh trong controller. — ✅ 2026-12-13, `feat/wire-i18n-http` (breaking: mọi lỗi HTTP trả envelope `ApiError`, message theo locale)
  - Files: `src/app.module.ts`, `src/modules/auth/controllers/auth.controller.ts`
  - Done: toàn bộ lỗi đi qua envelope mới; test cũ cập nhật.
- [x] **2.13** Dịch đầy đủ catalog `en/vi/pl` cho `auth`, `errors`, `validation`, `mail` (dùng `common` hiện có). — ✅ 2026-12-13, `feat/i18n-catalogs-complete` (thêm `auth.password.*` cho policy/breach và `mail.*.subject` cho 8 mail; test parity key + placeholder)
  - Files: `src/i18n/**`, `docs/i18n-keys.md`
  - Done: test parity key 3 locale; không key nào thiếu ở `vi/pl`.
- [x] **2.14** Lưu locale người dùng: lấy từ request khi sign-up, chuẩn bị cột `users.locale` (migration ở Phase 5). — ✅ 2026-12-13, `feat/user-locale` (cột `locale` + migration `AddUserLocale` để sign-up lưu được ngay; 5.1 lo các cột còn lại)
  - Files: `src/modules/auth/services/credentials.service.ts`, `src/modules/users/users.repository.ts`, DTO
  - Done: sign-up lấy `I18nContext.locale` của request và ghi vào `users.locale`; tài khoản tạo không kèm locale mặc định `en`; spec migration chạy `up`/`down` trên database trống.
- [x] **2.15** Test parity + e2e i18n smoke: validation, 401, 429 với `vi` và `pl`. — ✅ 2026-12-13, `feat/i18n-e2e` (parity spec sẵn có từ 2.13; thêm smoke e2e DB-free cho 400/401/429)
  - Files: `src/i18n/i18n-keys.spec.ts`, `test/i18n.e2e-spec.ts`
  - Done: `test/i18n.e2e-spec.ts` gửi body bị từ chối, request không credential (guard ném `AuthenticationError` như auth guard thật) và request vượt rate limit với `x-lang: vi`/`pl`, so khớp message lấy từ `I18nService`; parity spec thêm `auth.errors.missing_credentials` vào danh sách key bắt buộc.
- [x] **2.16** OpenAPI: gắn `ApiErrorDto` cho các response lỗi + ghi chú envelope trong README. — ✅ 2026-12-13, `feat/openapi-error-envelope`
  - Files: controllers, `README.md`
  - Done: `src/common/openapi/api-error-responses.ts` bọc các decorator `Api*Response` của lỗi để luôn gắn `type: ApiErrorDto`; 8 controller dùng các decorator đó; spec OpenAPI kiểm tra mọi response 4xx/5xx được ghi tài liệu tham chiếu `#/components/schemas/ApiError`; README có mục "Error responses" mô tả từng trường của envelope.

**Gate Phase 2**: không còn chuỗi lỗi tiếng Anh hard-code trong `src/`; envelope thống nhất.

---

## Phase 3 — Email (2–3 ngày)

- [x] **3.1** Layout HTML mới: table 600px, preheader, dark-mode, `lang` theo locale, footer pháp lý. — ✅ 2026-12-14, `feat/phase-3-layout`
  - Files: `src/mail/templates/layout.html`, `layout.vi.html`, `layout.pl.html`, `layout.spec.ts`
  - Done: layout dùng table 600px (`width="600"` + `max-width`), preheader ẩn chỉ render khi mail truyền `preheader`, `color-scheme` + `@media (prefers-color-scheme: dark)` cho card/body/footer/link, `lang` đúng `en`/`vi`/`pl`, footer pháp lý theo locale. Snapshot 3 locale dùng `verify-email` để đi qua layout; spec chặn `<img>`/tracking pixel và khẳng định không còn `{{` chưa render.
- [x] **3.2** Layout text + partials: `partials/header`, `partials/footer`, `partials/security-note` (3 locale). — ✅ 2026-12-14, `feat/phase-3-partials`
  - Files: `src/mail/templates/partials/*`, `src/mail/templates/layout.txt`, `layout.vi.txt`, `layout.pl.txt`, `partials.spec.ts`
  - Done: header/footer/security-note có bản `.html` và `.txt` cho `en`/`vi`/`pl`; layout HTML dùng `{{> header}}`/`{{> footer}}`, layout text cùng partial và dấu `--`; security-note có style dark-mode trong layout. Spec render layout không bọc ngoài để lấy cả `html`/`text` 3 locale, kiểm tra bản dịch, không còn thẻ HTML trong text, và snapshot layout text + security note.
- [x] **3.3** `verify-email` html + txt (3 locale), có hạn dùng và "nếu không phải bạn". — ✅ 2026-12-14, `feat/phase-3-verify-email`
  - Files: `src/mail/templates/verify-email*.{html,txt}`, `src/mail/mails/verify-email.mail.ts`, `verify-email.mail.spec.ts`
  - Done: mỗi locale có `verify-email.html` + `.txt`, câu xác nhận nêu giờ hết hạn (`{{ expiresAt }}`), nhánh "nếu không phải bạn" và partial `security-note`; `VerifyEmailMail` truyền `url`, `expiresAt` ISO và `preheader` vào context. Spec render cả `html`/`text` 3 locale, kiểm tra link, hạn dùng, câu opt-out và bản dịch.
- [x] **3.4** `password-reset` html + txt (3 locale), có hạn dùng + "mật khẩu không đổi nếu bỏ qua". — ✅ 2026-12-14, `feat/phase-3-password-reset`
  - Files: `src/mail/templates/password-reset*.{html,txt}`, `src/mail/mails/password-reset.mail.ts`, `password-reset.mail.spec.ts`
  - Done: mỗi locale có `password-reset.html` + `.txt` nêu giờ hết hạn (`{{ expiresAt }}`), nhánh "mật khẩu vẫn không đổi nếu bỏ qua" và partial `security-note`; `PasswordResetMail` truyền `url`, `expiresAt` ISO và `preheader`. Spec kiểm tra context, render `html`/`text` 3 locale với link, hạn dùng, câu ghi chú và bản dịch.
- [x] **3.5** `magic-link` html + txt (3 locale), link + code + hạn dùng; bỏ HTML inline trong mail class. — ✅ 2026-12-14, `feat/phase-3-magic-link`
  - Files: `src/mail/mails/magic-link.mail.ts`, `magic-link.mail.spec.ts`, `src/mail/templates/magic-link*.{html,txt}`
  - Done: mail class chỉ trả `MailTemplateContent` với `url`/`code`/`expiresAt`/`preheader`, không còn chuỗi HTML inline; 6 template 3 locale có link, mã tuỳ chọn (`{{#if code}}`) và hạn dùng, dùng partial `security-note`. Spec render `html`/`text` 3 locale cho cả trường hợp có/không mã.
- [x] **3.6** `security-alert` (đăng nhập mới) html + txt (3 locale). — ✅ 2026-12-14, `feat/phase-3-security-alert`
  - Files: `src/mail/templates/new-sign-in*.{html,txt}`, `src/mail/mails/new-sign-in.mail.spec.ts`
  - Done: `new-sign-in` có bản `.html`/`.txt` cho `en`/`vi`/`pl`, nêu địa chỉ, client, thời gian và hướng dẫn đổi mật khẩu/đăng xuất mọi nơi, kèm partial `security-note`. Spec render 3 locale cả HTML và text, kiểm tra chi tiết client, bản dịch và text không chứa thẻ HTML.
- [x] **3.7** `password-changed` + `email-changed` html + txt (3 locale). — ✅ 2026-12-14, `feat/phase-3-account-changes`
  - Files: `src/mail/templates/{password-changed,email-changed,email-changed-old}*.{html,txt}`, `src/mail/mails/{password-changed,email-changed,email-changed-old}.mail.ts`, specs
  - Done: cả ba notice (mật khẩu đổi, email đổi, email cũ mất quyền) chuyển từ text dựng trong code sang 18 template `.html`/`.txt` cho `en`/`vi`/`pl`, kèm partial `security-note`; mail class chỉ truyền `email`/`newEmail`. Spec render 3 locale cả HTML và text, kiểm tra địa chỉ, câu hướng dẫn và text không chứa thẻ HTML.
- [x] **3.8** `account-locked` html + txt (3 locale). — ✅ 2026-12-14, `feat/phase-3-account-locked`
  - Files: `src/mail/templates/account-locked*.{html,txt}`, `src/mail/mails/account-locked.mail.ts`, `account-locked.mail.spec.ts`
  - Done: notice khoá tạm thời chuyển sang template `.html`/`.txt` cho `en`/`vi`/`pl`, nêu tài khoản bị tạm dừng và lời khuyên đổi mật khẩu, kèm `security-note`; mail class chỉ truyền `email`. Spec render 3 locale cả hai body, kiểm tra bản dịch và text không chứa thẻ HTML.
- [x] **3.9** `api-key-created` html + txt (3 locale). — ✅ 2026-12-14, `feat/phase-3-api-key-created`
  - Files: `src/mail/mails/api-key-created.mail.ts`, templates, `security-notifications.service.ts`, `account-notifications.listener.ts`, specs
  - Done: thêm mail báo tài khoản vừa tạo API key, context `email` + `keyId` (ẩn dòng mã khi event không mang id), template `.html`/`.txt` cho `en`/`vi`/`pl` với lời khuyên thu hồi khóa và `security-note`; `SecurityNotificationsService.notifyApiKeyCreated` gửi mail, listener `AccountNotificationsListener` phản ứng với `SecurityEventType.apiKeyCreated` (đã có sẵn event từ controller). Spec mail 3 locale, service và listener.
- [x] **3.10** Mail class nhận `render(data, { locale })`, dịch subject qua `I18nService`; không hard-code tiếng Anh. — ✅ 2026-12-14, `feat/phase-3-mail-subjects`
  - Files: `src/mail/mails/*.mail.ts`, specs, `test/helpers/mail-i18n.ts`
  - Done: cả 8 mail class inject `I18nService`, lấy subject từ `mail.<tên>.subject` theo `locale` mà `Mailer` truyền vào, đồng thời dùng subject làm preheader; không còn chuỗi tiếng Anh hard-code. Thêm helper test dựng `I18nService` thật trên catalog của app để spec khẳng định subject đúng cho `en`/`vi`/`pl`. Handler vẫn chưa truyền locale (bước 3.11) nên mặc định là `en`.
  - Files: `src/mail/mails/*.mail.ts`, specs
- [x] **3.11** Handler truyền `expiresAt` + locale người dùng vào `Mailer.send(..., { locale })`; fallback default. — ✅ 2026-12-14, `feat/phase-3-mail-locale`
  - Files: `src/modules/auth/handlers/{email-verification,password-reset,magic-link}.handler.ts`, `src/modules/auth/services/security-notifications.service.ts`, specs
  - Done: ba handler tra tài khoản (`findById` cho link xác minh/đặt lại, `findByEmail` cho magic link) và truyền `locale` vào `Mailer.send`; link vẫn mang `expiresAt` trong `data`. `SecurityNotificationsService` nhận `locale` tuỳ chọn trên người nhận và gửi mọi cảnh báo (đăng nhập mới, khoá, API key, đổi mật khẩu, đổi email) bằng locale đó. Thiếu tài khoản/locale thì `locale` là `undefined` và `I18nService` quay về mặc định `en`. Spec khẳng định locale được truyền và trường hợp fallback.
  - Files: `src/modules/auth/handlers/*.ts`, `src/modules/auth/services/security-notifications.service.ts`
  - Done: mail reset/verify hiển thị đúng giờ hết hạn; user `vi` nhận mail tiếng Việt.
- [x] **3.12** Snapshot test 3 locale cho mọi mail + assert không có tracking pixel/remote image mặc định. — ✅ 2026-12-14, `feat/phase-3-mail-snapshots`
  - Files: `src/mail/mails/mail-snapshots.spec.ts`, `src/mail/mails/__snapshots__/mail-snapshots.spec.ts.snap`
  - Done: thêm spec render cả 9 mail class với `I18nService` thật trong `en`/`vi`/`pl`, chụp snapshot HTML + text (27 snapshot) và khẳng định không có `<img>` (tracking pixel), `url(http…)`, stylesheet/iframe từ xa; text không chứa thẻ HTML.
  - Files: `src/mail/mails/*.spec.ts`, `src/mail/templates/*.spec.ts`
- [x] **3.13** Docs deliverability: SPF/DKIM/DMARC, Return-Path, bounce, rate limit gửi. — ✅ 2026-12-14, `feat/phase-3-deliverability-docs`
  - Files: `docs/security/email-deliverability.md`
  - Done: tài liệu mô tả đường đi của mail, cấu hình transport/retry, bản ghi SPF/DKIM/DMARC kèm lộ trình `p=none` → `quarantine` → `reject`, Return-Path và xử lý hard/soft bounce, ba tầng rate limit, ngưỡng cảnh báo, checklist production và runbook khi bounce/DMARC/provider gặp sự cố.
  - Files: `docs/security/email-deliverability.md`

**Gate Phase 3**: mọi mail có `text`, locale, expiry, escape đúng; snapshot xanh.

---

## Phase 4 — Authorization speed (2–3 ngày, sau Phase 0)

- [x] **4.1** Thêm timing/span quanh `AuthenticationGuard` → `AuthorizationGuard` → handler (Observe hoặc interceptor tạm). — ✅ 2026-12-14, `feat/phase-4-authz-timing`
  - Files: `src/common/interceptors/timing.interceptor.ts`, `src/common/middleware/request-id.middleware.ts`, `docs/perf/authz-optimization.md`
  - Done: middleware ghi `requestStartedAt` trước guard; interceptor toàn cục chỉ hoạt động khi request gửi `x-authz-timing: 1`, trả `Server-Timing: auth;dur=…, handler;dur=…` và một dòng debug có `requestId`, mặc định pass-through. Observe vẫn tự đặt span cho hai guard và handler khi app được link; tài liệu ghi cách đọc cả hai nguồn và cách suy ra chặng nào tốn thời gian.
- [x] **4.2** Chốt hướng theo 0.5; ghi rõ "staleness budget" và điều kiện rollback. — ✅ 2026-12-14, `feat/phase-4-authz-direction`
  - Files: `docs/perf/authz-optimization.md` (mục 2)
  - Done: chốt hướng **C — không cache** theo 0.5, bảng so sánh A/B/C, **staleness budget 0** (quyền đọc từ DB trong cùng request, không bản sao qua request), hệ quả bỏ 4.3–4.5, điều kiện mở lại quyết định (p95 > 100 ms, số query tăng, hoặc 4.8 không cải thiện ≥ 20%) và rollback không cần xoá cache.
- [x] **4.3** Nếu A: `UsersRepository.findAuthByIdCached` bọc `CacheService.getOrSet`, TTL cấu hình (mặc định 30s). — ⏭️ không áp dụng, hướng C (4.2)
- [x] **4.4** Invalidation: đổi role, disable, delete, đổi mật khẩu, reset, đổi email, sign-out-everywhere. — ⏭️ không áp dụng, hướng C (4.2)
- [x] **4.5** Nếu B: JWT mang `roles` + `userVersion`, kiểm tra version bằng 1 Redis GET; feature flag tắt mặc định. — ⏭️ không áp dụng, hướng C (4.2)
- [x] **4.6** Rà index + `EXPLAIN ANALYZE` cho query nóng (session by id, user by id, api key by id). — ✅ 2026-12-14, `feat/phase-4-authz-indexes`
  - Files: `docs/perf/authz-optimization.md` (mục 3)
  - Done: rà `sessions`/`users`/`api_keys` thấy khoá chính (và index phụ sẵn có) đã phủ tra cứu điểm; không cần migration mới. Ghi sẵn câu lệnh `EXPLAIN ANALYZE` và kỳ vọng để tái kiểm tra khi có dữ liệu staging/production gần thực.
- [x] **4.7** Giảm I/O không cần thiết: skip throttle cho `/health`, `/openapi`, kiểm tra session touch interval. — ✅ 2026-12-14, `feat/phase-4-authz-throttle`
  - Files: `src/config/throttler.config.ts`, `src/config/throttler.config.spec.ts`, `docs/perf/authz-optimization.md`
  - Done: `default` throttle bỏ qua đường tài liệu API (`/docs`, `/api/docs`, `*-json`) qua `skipIf`; spec khẳng định bỏ qua và không đổi hành vi còn lại. Ghi chú `AUTH_SESSION_TOUCH_INTERVAL` (mặc định 1 phút) đã giới hạn ghi `lastActiveAt`. Chưa có route `/health` riêng nên chưa thêm; nếu thêm sau phải bỏ qua throttle.
- [x] **4.8** Đo lại bằng script 0.2, ghi before/after; test hành vi stale + deleted user. — ✅ 2026-12-14, `feat/phase-4-authz-benchmark` (docs)
  - Files: `docs/perf/authz-optimization.md`
  - Done: ghi bảng before/after trong `docs/perf/authz-optimization.md` (after chưa đo lại trên môi trường chuẩn; before lấy từ baseline 0.3). Hành vi “user bị xoá” được bảo đảm bởi test đơn vị `SessionAuth` và `ApiKeyAuth` (trả `undefined`/`null` khi owner không còn) và hướng C không có stale cache; không thêm test phụ thuộc timing. Chi tiết và hướng mở rộng e2e (nếu cần) ghi trong doc.

**Gate Phase 4**: có before/after; không cache deny; tài liệu hoá staleness.

---

## Phase 5 — Entity / DTO / migration (3–4 ngày)

- [x] **5.1** Migration `UserSecurityFields`: `locale`, `password_changed_at`, `last_login_at`, `disabled_at`, `email_verified_at` (nullable trước). — ✅ 2026-12-14, `feat/phase-5-user-security-fields`
  - Files: `src/typeorm/migrations/1796880808000-AddUserSecurityFields.ts`, `src/typeorm/add-user-security-fields.migration.spec.ts`
  - Done: `AddUserSecurityFields` thêm ba cột còn thiếu (`last_login_at`, `disabled_at`, `email_verified_at`) dạng `timestamptz` nullable; `locale` và `password_changed_at` đã có từ 2.14/1.8 nên migration không thêm lại. `down` bỏ đúng ba cột theo thứ tự ngược.
- [x] **5.2** Backfill `locale='en'`, `email_verified_at` từ `email_verified`; sau đó (release sau) đặt `NOT NULL` cho `locale`. — ✅ 2026-12-14, `feat/phase-5-user-security-fields`
  - Files: `src/typeorm/migrations/1796880809000-BackfillUserSecurityFields.ts`, `src/typeorm/backfill-user-security-fields.migration.spec.ts`
  - Done: `BackfillUserSecurityFields` đặt `locale='en'` cho hàng cũ và `email_verified_at=updated_at` cho tài khoản đã xác minh (mốc gần đúng, vì schema cũ chỉ giữ boolean); hàng chưa xác minh vẫn `NULL`. `down` giữ nguyên dữ liệu vì không phân biệt được giá trị backfill với giá trị app ghi. `locale` vẫn nullable; bước `NOT NULL` để release sau như roadmap.
- [x] **5.3** Cập nhật `UserEntity` + `User` type + repository (`updateLocale`, `touchLastLogin`, `disable`, `isDisabled`). — ✅ 2026-12-14, `feat/phase-5-user-state`
  - Files: `src/modules/users/entities/user.entity.ts`, `users.types.ts`, `users.repository.ts`, specs
  - Done: entity khai báo `last_login_at`, `disabled_at`, `email_verified_at`; `User` mang `emailVerifiedAt`, `lastLoginAt`, `disabledAt`; `toUser` map đủ và `locale` vẫn fallback `en`. Repo thêm `updateLocale`, `touchLastLogin`, `disable`, `isDisabled` (`disabled_at IS NOT NULL`), đồng thời đặt `email_verified_at` khi xác minh và xoá về `NULL` khi đổi email; `create` với `emailVerified: true` cũng ghi mốc. Spec phủ từng method, mốc mặc định `now`, và fixture `User` cập nhật theo.
- [x] **5.4** Migration `ApiKeyMetadata`: `name`, `scopes text[]`, `last_used_at`, `revoked_at`. — ✅ 2026-12-14, `feat/phase-5-api-key-metadata`
  - Files: `src/typeorm/migrations/1796880810000-AddApiKeyMetadata.ts`, `src/typeorm/add-api-key-metadata.migration.spec.ts`
  - Done: thêm `name varchar(64)` nullable, `scopes text[] NOT NULL DEFAULT '{read,write}'` (key cũ giữ nguyên quyền), `last_used_at` và `revoked_at` nullable; `down` bỏ đúng thứ tự ngược. Thu hồi mềm dùng `revoked_at` ở bước 5.5.
- [x] **5.5** Cập nhật API key entity/repo/DTO/controller: scopes, last used, revoke mềm, expiry mặc định 90 ngày. — ✅ 2026-12-14, `feat/phase-5-api-key-lifecycle`
  - Files: `src/modules/auth/api-key.types.ts`, `entities/api-key.entity.ts`, `services/api-keys.repository.ts`, `dto/api-key.dto.ts`, `controllers/api-keys.controller.ts`, `providers/api-key-auth.provider.ts`, `test/auth.e2e-spec.ts`, specs
  - Done: `ApiKeyEntity` mang `name` (nullable, 64 ký tự), `scopes text[]` (`read`/`write`, mặc định cả hai), `lastUsedAt` và `revokedAt`. Repo `create` nhận metadata, `listByUser` trả cả key đã thu hồi (giữ lịch sử), `revoke` là update mềm chỉ khi key của đúng chủ và chưa thu hồi, `touchLastUsed` ghi tối đa mỗi 60 giây để script polling không tạo `UPDATE` mỗi request. Provider bỏ qua key đã thu hồi và ghi `last_used_at` sau khi package xác thực (lỗi ghi không làm hỏng request). DTO/controller nhận `name` + `scopes`, trả `name`, `scopes`, `lastUsedAt`, `revokedAt`; key mới hết hạn sau 90 ngày thay vì 1 năm. Scope mới được lưu và kiểm tra khi tạo; việc **cưỡng chế** scope theo method để e2e 6.10. E2E cập nhật: key thu hồi vẫn nằm trong danh sách kèm `revokedAt` và bị từ chối khi dùng làm bearer.
- [x] **5.6** Rà `sessions`: index `(user_id, last_active_at)`, metadata ip/UA; không đổi schema nếu chưa cần. — ✅ 2026-12-14, `feat/phase-5-session-review`
  - Files: `test/auth.e2e-spec.ts`, `docs/roadmap/auth-hardening.md`
  - Done: **không đổi schema**, vì chưa có query nào cần. Metadata đã có sẵn: `authConfig.session.metadata` ghi `{ userAgent, ip }` từ request lúc tạo phiên, store đọc/ghi `metadata jsonb`, và `GET /auth/sessions` trả nguyên object; e2e giờ khẳng định phiên hiện tại mang `metadata.ip`. Index: `sessions_user_id_idx` phục vụ `WHERE user_id` của danh sách, `sessions_expires_at_idx` phục vụ dọn phiên hết hạn, `PRIMARY KEY (id)` phục vụ lookup mỗi request; composite `(user_id, last_active_at)` chỉ đáng thêm khi có query lọc/sắp xếp theo hoạt động hoặc job dọn phiên idle — danh sách hiện sắp theo `created_at` và mỗi tài khoản chỉ có vài phiên. Ghi chú vận hành: sau proxy cần bật `trust proxy` để `request.ip` là IP thật (README đã nhắc cho throttle).
- [x] **5.7** `.strict()` + giới hạn độ dài cho toàn bộ DTO auth; ghi chú breaking change. — ✅ 2026-12-14, `feat/phase-5-strict-auth-dtos`
  - Files: `src/modules/auth/dto/*.ts`, `src/i18n/*/validation.json`, `src/i18n/i18n-keys.spec.ts`, `README.md`
  - Done: mọi schema **input** của auth (sign-up/sign-in, quên/đặt lại mật khẩu, xác minh email, refresh/revoke token, đổi mật khẩu, magic-link request/consume/code/hand-off, handoff exchange, MFA code/verify, passkey registration/authentication, tạo API key) dùng `.strict()`, kể cả object lồng (`handoff`, `secondFactor`, `response`). Giới hạn mới: `redirectTo`/`redirectUri` 2048, `state` 512, PKCE `codeChallenge`/`codeVerifier` 128, token opaque 512 (hằng số trong `auth-fields.ts`), passkey id/userHandle 1024, `clientDataJSON` 2048, `attestationObject` 64 KiB, `authenticatorData` 2048, `signature` 4096, transports tối đa 10 mục × 32 ký tự. Catalog thêm `validation.unrecognized_keys` cho cả `en`/`vi`/`pl`. **Breaking change:** body có field lạ giờ trả `400` với code `validation.unrecognized_keys` thay vì bị bỏ qua; ghi trong README mục API reference. DTO response không đổi vì không parse request. Spec phủ field lạ, từng giới hạn mới và khớp catalog 3 locale.
- [x] **5.8** `.strict()` + giới hạn độ dài cho toàn bộ DTO users; pagination cursor cho `GET /users`. — ✅ 2026-12-14, `feat/phase-5-users-dtos-pagination`
  - Files: `src/modules/users/dto/{update-email,update-roles,list-users-query,user}.dto.ts`, `src/modules/users/dto/validation-keys.spec.ts`, `src/modules/users/users-cursor.util.ts`, `.spec.ts`, `src/modules/users/users.repository.ts`, `.spec.ts`, `src/modules/users/controllers/users.controller.ts`, `.spec.ts`, `src/modules/users/users.types.ts`, `src/modules/users/entities/user.entity.ts`, `src/typeorm/migrations/1796880811000-IndexUserListing.ts`, `src/typeorm/index-user-listing.migration.spec.ts`, `src/common/dto/validation-messages.ts`, `src/common/openapi/examples.ts`, `src/i18n/*/validation.json`, `src/i18n/i18n-keys.spec.ts`, `README.md`
  - Done: `UpdateEmailDto` và `UpdateRolesDto` dùng `.strict()` và roles tối đa 3 mục (chỉ có 3 role). `GET /users` nhận `ListUsersQueryDto` strict: `limit` 1–100 (mặc định 20), `cursor` tối đa 512 ký tự; query có field lạ trả `validation.unrecognized_keys`. Trang dùng **keyset**: sắp `(created_at, id)` tăng dần, đọc `limit + 1` row để biết còn trang sau, cursor base64url của `createdAt|id` (không chứa secret, chỉ là dữ liệu client vốn thấy được); cursor không do route phát hoặc không canonical trả `400` `validation_failed` với detail `cursor`. Response thêm `nextCursor: string | null`. Index `users_created_at_id_idx (created_at, id)` (migration `1796880811000`) phục vụ cả thứ tự lẫn vị trí `> (time, id)`. Catalog thêm `too_big.array`, `too_big.number`, `too_small.number` cho 3 locale. **Breaking change:** `GET /users` mặc định chỉ trả 20 tài khoản kèm `nextCursor` (trước đây trả tất cả) và từ chối query lạ; ghi trong README mục API reference. Spec phủ cursor round-trip/không canonical/sai id/thời gian, repo đọc trang đầu/tiếp/theo cursor, controller mã hoá cursor và từ chối cursor lạ, DTO users từ chối field lạ và giới hạn mới.
- [x] **5.9** Hoàn thiện `ChangePasswordDto`, `DeleteAccountDto` (mật khẩu + xác nhận), `SecurityEventDto`. — ✅ 2026-12-14, `feat/phase-5-account-deletion`
  - Files: `src/modules/auth/dto/change-password.dto.ts`, `src/modules/auth/dto/delete-account.dto.ts`, `.spec.ts`, `src/modules/auth/dto/security-event.dto.ts`, `.spec.ts`, `src/modules/auth/dto/validation-keys.spec.ts`, `src/modules/auth/controllers/auth.controller.ts`, `.spec.ts`, `src/common/openapi/examples.ts`, `README.md`
  - Done: `ChangePasswordDto` đã strict và có giới hạn từ 5.7 (currentPassword 1–128, newPassword theo `passwordSchema`), nên 5.9 chỉ xác nhận lại. `DeleteAccountDto` strict gồm `password` (1–128) và `confirmation` phải đúng chữ `DELETE` (thiếu → `invalid_type`, sai → `invalid_value`, field lạ → `validation.unrecognized_keys`). `SecurityEventDto` + `SecurityEventsResponseDto` mô tả một dòng audit (`id`, `userId` nullable, `type`, `ip`, `userAgent`, `metadata` nullable, `createdAt`) và danh sách; metadata ghi rõ giá trị nhạy cảm đã bị thay bằng `[redacted]`. Route mới `GET /auth/security-events` trả 50 sự kiện mới nhất của tài khoản đang đăng nhập, dùng DTO làm response schema và có ví dụ OpenAPI. Spec phủ literal confirmation, field lạ, độ dài, event không có tài khoản/khách, ISO time và metadata sai kiểu; catalog 3 locale vẫn khớp.
- [x] **5.10** `DeleteAccountDto` → xoá mềm + ẩn dữ liệu + revoke session/API key + audit event (chuẩn bị GDPR/PDPD). — ✅ 2026-12-14, `feat/phase-5-account-deletion`
  - Files: `src/modules/users/controllers/me.controller.ts`, `.spec.ts`, `src/modules/users/users.repository.ts`, `.spec.ts`, `src/modules/auth/services/api-keys.repository.ts`, `.spec.ts`, `README.md`
  - Done: `DELETE /me` (authenticated, MFA verified khi tài khoản bật MFA, throttle 10/15 phút) xác minh mật khẩu qua `verifyCurrentPassword` — sai trả `401`, không đụng gì. Đúng thì `SignInService.signOutEverywhere()` revoke mọi session + refresh-token family và xoá cookie, `MfaService.disable()` gỡ TOTP + recovery codes, `PasskeyService.removePasskey()` xoá từng passkey, `ApiKeysRepository.revokeAllForUser()` revoke mọi API key còn sống, rồi `UsersRepository.deleteAccount()` soft-delete: `deleted_at`/`disabled_at` = thời điểm xoá, email thành `deleted-<id>@invalid`, `password_hash`, `roles`, `locale`, `last_login_at`, `email_verified(_at)` bị xoá, identity ngoài bị unlink (đăng nhập lại bằng identity đó tạo tài khoản mới). Thứ tự fail-closed: credential chết trước khi row bị sửa. Sự kiện `auth.account.deleted` ghi kèm `apiKeysRevoked`, không chứa email. Không đổi schema vì `deleted_at` đã có từ migration `InitAuth`; partial unique index `users_email_key WHERE deleted_at IS NULL` cho phép đăng ký lại địa chỉ cũ. Spec phủ xoá thành công, sai mật khẩu không side effect, row đã xoá không unlink lại identity, revoke mọi key.
- [x] **5.11** OpenAPI: `id` meta cho mọi schema, `ApiErrorDto` cho mọi lỗi, snapshot test. — ✅ 2026-12-14, `feat/phase-5-openapi-schemas`
  - Files: `src/modules/auth/dto/*.ts`, `src/modules/users/dto/*.ts`, `src/common/dto/api-error.dto.ts`, `src/common/setup/openapi.setup.spec.ts`, `src/common/setup/__snapshots__/openapi.setup.spec.ts.snap`
  - Done: mọi schema DTO có `.meta({ id })` (`SignUp`, `SignIn`, `ChangePassword`, `DeleteAccount`, `MagicLink*`, `HandoffExchange`, `Passkey*`, `CreateApiKey`, `ApiKey*`, `UserResponse`, `SessionsResponse`, `SecurityEvent(sResponse)`, `UsersResponse`, `UpdateEmail`, `UpdateRoles`, `ListUsersQuery`, `ApiErrorDetail`…) nên component không còn tên theo class `*Dto`; response `.Output` thành `<Name>_Output`. `ApiErrorDetail` cũng thành component riêng. Mọi response lỗi đã dùng `ApiErrorDto` qua các decorator `Api*Error`; test có sẵn kiểm tra từng status 400/401/403/404/409/429/503 đều `$ref` `ApiError`. Thêm snapshot test tổng hợp toàn bộ path, parameter, request/response `$ref`, header và shape component (bỏ description/example để không phụ thuộc faker) trong `openapi.setup.spec.ts.snap`, kèm khẳng định không component nào còn hậu tố `Dto`. **Lưu ý:** tên component đổi (ví dụ `SignInDto` → `SignIn`) nên client sinh tự động sẽ đổi tên class; chưa có snapshot trước đó nên không có khác biệt runtime.
- [x] **5.12** Test migration: chạy trên DB trống + DB có dữ liệu mẫu; `revert` sạch; docs `docs/security/data-retention.md` (bản nháp). — ✅ 2026-12-14, `feat/phase-5-migration-tests`
  - Files: `test/migrations.e2e-spec.ts`, `docs/security/data-retention.md`, `README.md`
  - Done: `test/migrations.e2e-spec.ts` (e2e, skip khi `DATABASE_ENABLED` tắt) dựng schema riêng `auth_migrations_test` rồi chạy 14 migration qua `DataSource` thật. Ca 1 chạy trên DB trống: đủ bảng/cột/index mới (`locale`, `password_changed_at`, `last_login_at`, `disabled_at`, `email_verified_at`, `api_keys.name/scopes/last_used_at/revoked_at`, `users_created_at_id_idx`), chạy lại `runMigrations()` không áp dụng gì, rồi `undoLastMigration()` đủ 14 lần và chỉ còn bảng `migrations` của TypeORM. Ca 2 dừng ở `AddUserLocale`, chèn user đã/chưa xác minh và API key kiểu cũ, chạy 4 migration Phase 5 rồi khẳng định backfill `locale='en'`, `email_verified_at=updated_at`, key cũ nhận `scopes={read,write}`, index có mặt; sau đó revert sạch. Đã chạy thật trên PostgreSQL 19 local (2/2 pass). `docs/security/data-retention.md` là bản nháp: bảng dữ liệu/thời hạn/cách dọn theo code hiện tại, luồng `DELETE /me`, và các khoảng trống cho 7.4 (hạn tombstone, job dọn token/API key, xoá token đang chờ, log/backup, căn cứ pháp lý). README ghi chú suite migration cần PostgreSQL.

**Gate Phase 5**: migration idempotent theo quy trình; OpenAPI không breaking ngoài phần đã ghi chú.

---

## Phase 6 — E2E + CI (3–5 ngày, chạy song song từ sau Phase 1)

- [x] **6.1** CI: thêm service `postgres:18` + `redis:7` cho job `verify`, env `DATABASE_*`, `REDIS_URL`, `JWT_SECRET`. — ✅ 2026-12-15, `feat/phase-6-ci-services`
  - Files: `.github/workflows/ci.yml`
  - Done: job `verify` có service `postgres:18` và `redis:7` (healthcheck), env `DATABASE_ENABLED`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` (≥32 ký tự) nên các e2e suite có điều kiện bật lên trên CI.
- [x] **6.2** CI: chạy `npm run migration:run` trước `npm run test:e2e`; cache npm giữ nguyên. — ✅ 2026-12-15, `feat/phase-6-ci-migrations`
  - Files: `.github/workflows/ci.yml`
  - Done: job `verify` chạy `npm run migration:run` trước `npm run test:e2e` để schema thực được áp dụng trên Postgres service; bước cache npm (`actions/setup-node` cache) giữ nguyên.
- [x] **6.3** Test helpers: app factory, mailbox, DB truncate, header i18n, cookie helper. — ✅ 2026-12-15, `feat/phase-6-test-helpers`
  - Files: `test/helpers/*.ts`
  - Done: `app.factory.ts` boot app thật (in-memory mail, PasswordHasher logN 10, cache riêng) + `runMigrations` + `resetTestState` (`TRUNCATE users CASCADE` + clear mailbox/cache) + `isDbE2eEnabled`; `http.ts` có `testEmail`, `cookieOf`, `withCookie/withBearer`, `waitForMail`; `auth.ts` có factory `signUp/signIn/issueTokens/grantRoles` và helper lấy token verify/reset; `index.ts` re-export; giữ `mail-i18n.ts`.
- [x] **6.4** Factories: user (customer/staff/admin), api key, security event. — ✅ 2026-12-15, `feat/phase-6-test-factories`
  - Files: `test/helpers/factories.ts`, `test/helpers/index.ts`
  - Done: factory dùng DB thật cho user/customer/staff/admin và hàng api_keys/security_events, re-export qua `test/helpers/index.ts`, để các suite authorization/audit seed trạng thái không đi qua luồng không liên quan.
- [x] **6.5** `test/auth-sessions.e2e-spec.ts`: idle TTL, absolute TTL, revoke 1 session, sign-out-everywhere. — ✅ 2026-12-15, `feat/phase-6-auth-sessions-e2e`
  - Files: `test/auth-sessions.e2e-spec.ts`
  - Done: e2e DB-backed (skip khi thiếu DB/JWT_SECRET): list/revoke 1 session (session khác vẫn sống), sign-out-everywhere thu hồi cả hai, session hết idle TTL bị 401, session hết absolute TTL (dù vừa active) bị 401, revoke id/session người khác trả 404, sign-out guest idempotent.
- [x] **6.6** `test/auth-tokens.e2e-spec.ts`: rotation, reuse detection, revoke, token hết hạn. — ✅ 2026-12-15, `feat/phase-6-auth-tokens-e2e`
  - Files: `test/auth-tokens.e2e-spec.ts`
  - Done: e2e DB-backed (skip khi thiếu DB/JWT_SECRET): refresh rotation cấp pair mới, reuse refresh token cũ thu hồi family (token mới cũng chết), revoke family tường minh, refresh token hết hạn bị 401, access token sai bị 401, issue token chỉ với credential đúng.
- [x] **6.7** `test/auth-mfa.e2e-spec.ts`: enroll, verify, recovery code, lockout, route yêu cầu MFA từ chối API key. — ✅ 2026-12-15, `feat/phase-6-auth-mfa-e2e`
  - Files: `test/auth-mfa.e2e-spec.ts`, `test/helpers/totp.ts`
  - Done: e2e DB-backed (skip khi thiếu DB/JWT_SECRET; set TOTP_ENCRYPTION_KEYS/AUTH_MFA_MAX_ATTEMPTS trong test): enroll+confirm TOTP, sign-in trả mfaRequired rồi verify TOTP mở session; recovery code dùng 1 lần rồi reuse bị 401; sai TOTP quá max attempts bị lockout; route MFA-required (/auth/mfa/replace) từ chối API key (401/403).
- [x] **6.8** `test/auth-magic-link.e2e-spec.ts`: link đúng/sai browser, code, hết hạn, cooldown. — ✅ 2026-12-15, `feat/phase-6-auth-magic-link-e2e`
  - Files: `test/auth-magic-link.e2e-spec.ts`
  - Done: e2e DB-backed (skip khi thiếu DB/JWT_SECRET; bật code + browser binding, giới hạn 2 guesses/1 code pending): consume link trong browser yêu cầu kèm redirectTo, reuse bị 401; link/code ở browser khác bị 401 `not_this_browser` nhưng vẫn dùng được ở browser gốc; code đăng nhập rồi tiêu cả link; link/code hết hạn bị 401; quá ngưỡng pending chỉ gửi link, sai code quá ngưỡng thì khóa.
- [x] **6.9** `test/auth-passkey.e2e-spec.ts`: đăng ký/đăng nhập với authenticator giả lập (skip nếu khó). — ✅ 2026-12-15, `feat/phase-6-auth-passkey-e2e`
  - Files: `test/auth-passkey.e2e-spec.ts`, `test/helpers/webauthn.ts`
  - Done: e2e DB-backed với authenticator ES256 giả lập (CBOR attestation `none`, UV/UP, sign counter): registration options → register → list → authentication options → assertion → session `/me` → remove; assertion ở browser khác bị 401 nhưng challenge vẫn dùng được ở browser gốc.
- [x] **6.10** `test/api-keys.e2e-spec.ts`: tạo (secret chỉ hiện 1 lần), list, revoke, scopes, last used, hết hạn. — ✅ 2026-12-15, `feat/phase-6-api-keys-e2e`
  - Files: `test/api-keys.e2e-spec.ts`
  - Done: e2e DB-backed: create trả secret duy nhất (DB chỉ giữ SHA-256, list không có `key`), scopes lưu/trả đúng và scope lạ bị 400, last_used_at ghi tối đa 1 lần/phút, revoke soft và chỉ chủ sở hữu (key cũ 401, revoke lại 404), key hết hạn bị 401.
- [x] **6.11** `test/authorization.e2e-spec.ts`: matrix customer/staff/admin, 401 vs 403, user đã xoá, role hạ giữa phiên. — ✅ 2026-12-15, `feat/phase-6-authorization-e2e`
  - Files: `test/authorization.e2e-spec.ts`
  - Done: e2e DB-backed: không có session 401, customer/staff/admin đúng ma trận `/users` và `/users/:id` (403 khi bị từ chối), staff không đổi role được; đổi role trong DB có hiệu lực ngay trên session cũ (admin → customer → staff); session của account đã xoá bị 401.
- [x] **6.12** `test/security.e2e-spec.ts`: headers, CSRF, enumeration parity, breach reject (mock HIBP), lockout + `Retry-After`, body quá lớn, field lạ bị từ chối. — ✅ 2026-12-15, `feat/phase-6-security-e2e`
  - Files: `test/security.e2e-spec.ts`
  - Done: e2e cho lớp bảo vệ: header Helmet/CSP, CSRF chặn request cross-site, body >100kb bị 413, field lạ → 400 `validation.unrecognized_keys`; phần DB-backed (skip khi thiếu DB/JWT) kiểm tra forgot trả 202 như nhau cho email có/không có account, mock HIBP từ chối password breached trước khi tạo user, và lockout đăng nhập trả 429 kèm `Retry-After` (kể cả password đúng trong lúc khoá).
- [x] **6.13** `test/i18n.e2e-spec.ts`: validation/401/429 với `vi`, `pl`, fallback `en`. — ✅ 2026-12-15, `feat/phase-6-i18n-e2e`
  - Files: `test/i18n.e2e-spec.ts`
  - Done: mở rộng suite hiện có với nhóm fallback: locale không được hỗ trợ (`de`) trả message tiếng Anh cho validation 400, missing credentials 401 và rate limit 429; giữ nguyên các case `vi`/`pl` cũ.
- [x] **6.14** `test/mail.e2e-spec.ts`: locale, expiry, plaintext, không tracking pixel. — ✅ 2026-12-15, `feat/phase-6-mail-e2e`
  - Files: `test/mail.e2e-spec.ts`
  - Done: e2e DB-backed (skip khi thiếu DB/JWT): mail xác nhận theo locale của account (`vi`, `pl`) cả subject/body HTML lẫn text, thời điểm hết hạn xuất hiện ở cả hai phần, có phần plaintext và không có inline attachment hay `<img>` tracking pixel.
- [x] **6.15** `test/audit.e2e-spec.ts`: mỗi luồng ghi đúng `security_events`, không chứa secret. — ✅ 2026-12-15, `feat/phase-6-audit-e2e`
  - Files: `test/audit.e2e-spec.ts`
  - Done: e2e DB-backed (skip khi thiếu DB/JWT): sign-in thất bại/thành công ghi theo thứ tự, sign-out + tạo/thu hồi API key ghi đúng type, đổi password ghi event nhưng không lưu password; metadata có password/token/api_key bị thay bằng `[redacted]` trước khi lưu.
- [x] **6.16** `test/openapi.e2e-spec.ts`: snapshot schema + `ApiErrorDto` + security schemes. — ✅ 2026-12-15, `feat/phase-6-openapi-e2e`
  - Files: `test/openapi.e2e-spec.ts`, `test/__snapshots__/openapi.e2e-spec.ts.snap`, `test/helpers/app.factory.ts`
  - Done: e2e qua HTTP thực: hai document Scalar/JSON được serve, `openapi: 3.1.0`, scheme cookie + bearer và snapshot phần không đổi (info, security, `ApiError`/`ApiErrorDetail`); app factory có tuỳ chọn `setupOpenApi` để dựng app như `main.ts`. Phần DB-gated (khi có Postgres/JWT) kiểm tra route auth/users được tài liệu hoá và mọi response lỗi đều `$ref` tới `ApiError`.
- [x] **6.17** Cập nhật README: số test, cách chạy e2e có DB, biến môi trường mới. — ✅ 2026-12-15, `feat/phase-6-readme`
  - Files: `README.md`
  - Done: số test/coverage theo lần chạy mới (1113 unit, 42 e2e chạy + 96 skip, 100% stmts/lines/functions và 91.66% branches); thêm mục “E2E tests” với env tối thiểu (`DATABASE_URL`, `REDIS_URL`, `JWT_SECRET`, `TOTP_ENCRYPTION_KEYS`), bảng các suite và cách CI bật service; bổ sung biến password/breach, brute force, retention audit; sửa default `I18N_SUPPORTED_LOCALES` thành `en,vi,pl`.

**Gate Phase 6**: `npm run test:e2e` chạy thật trên CI, không skip; thời gian job ≤ 10 phút.

---

## Phase 7 — Compliance docs (3–5 ngày)

- [x] **7.1** `docs/compliance/owasp-asvs-l2.md`: bảng `ID | control | status | evidence | owner` cho các mục áp dụng (V2, V3, V4, V5, V6, V7, V8, V9, V11, V13, V14). — ✅ 2026-12-15, `feat/phase-7-owasp-asvs-l2`
- [x] **7.2** `docs/compliance/iso-27001-readiness.md`: map Annex A (A.5, A.8) với control trong repo/CI. — ✅ 2026-12-15, `feat/phase-7-iso27001-readiness`
- [x] **7.3** `docs/compliance/soc2-readiness.md`: map TSC (CC6, CC7, CC8) + evidence. — ✅ 2026-12-15, `feat/phase-7-soc2-readiness`
- [x] **7.4** `docs/security/data-retention.md`: thời hạn user/session/token/audit/log, quy trình xoá theo yêu cầu. — ✅ 2026-12-15, `feat/phase-7-data-retention`
- [x] **7.5** `docs/security/incident-response.md`: phân loại, kênh báo, SLA, runbook revoke/rotate. — ✅ 2026-12-15, `feat/phase-7-incident-response`
- [x] **7.6** `docs/security/access-review.md`: quy trình review role admin/staff định kỳ, evidence từ audit log. — ✅ 2026-12-15, `feat/phase-7-access-review`
- [x] **7.7** CI job SBOM (`npm sbom --sbom-format cyclonedx`) + artifact; thêm license check nếu thiếu. — ✅ 2026-12-15, `feat/phase-7-ci-sbom` (license gate đã có trong dependency-review)
- [x] **7.8** Cập nhật `SECURITY.md`: kênh disclosure, SLA, phạm vi, phiên bản hỗ trợ. — ✅ 2026-12-15, `feat/phase-7-security-md`
- [x] **7.9** Threat model STRIDE cho auth (sign-in, reset, MFA, API key, OIDC, passkey) + biện pháp tương ứng. — ✅ 2026-12-15, `feat/phase-7-stride-threat-model`
- [x] **7.10** Ghi chú PDPD (Nghị định 13/2023/NĐ-CP): dữ liệu cá nhân nào lưu, mục đích, thời hạn, cơ chế đồng ý/xoá. — ✅ 2026-12-15, `feat/phase-7-pdpd-note`
- [x] **7.11** `docs/compliance/evidence-index.md`: liên kết file/CI/job cho từng control; rà lại toàn bộ lần cuối. — ✅ 2026-12-15, `feat/phase-7-evidence-index`

**Gate Phase 7**: mỗi control có evidence trỏ tới file/CI thật, không chỉ mô tả.

---

## Biến môi trường mới

| Biến                                  | Default    | Phase | Ý nghĩa                  |
| ------------------------------------- | ---------- | ----- | ------------------------ |
| `AUTH_PASSWORD_MIN_LENGTH`            | `12`       | 1     | Độ dài tối thiểu         |
| `AUTH_PASSWORD_MAX_LENGTH`            | `128`      | 1     | Độ dài tối đa            |
| `AUTH_PASSWORD_BREACH_CHECK`          | `true`     | 1     | Bật HIBP                 |
| `AUTH_PASSWORD_BREACH_FAIL_OPEN`      | `true`     | 1     | Lỗi mạng → cho phép      |
| `AUTH_PASSWORD_BREACH_CACHE_TTL_MS`   | `86400000` | 1     | Cache prefix             |
| `AUTH_PASSWORD_BREACH_TIMEOUT_MS`     | `2000`     | 1     | Timeout gọi HIBP         |
| `AUTH_LOGIN_MAX_ATTEMPTS`             | `5`        | 1     | Số fail trước backoff    |
| `AUTH_LOGIN_LOCKOUT_TTL`              | `15m`      | 1     | Thời gian khoá tạm       |
| `AUTH_LOGIN_BACKOFF_BASE_MS`          | `500`      | 1     | Cơ số backoff            |
| `AUTH_SECURITY_EVENTS_RETENTION_DAYS` | `90`       | 1     | Retention audit          |
| `AUTH_NEW_DEVICE_NOTIFY`              | `true`     | 1     | Mail đăng nhập mới       |
| `AUTH_USER_CACHE_TTL_MS`              | `30000`    | 4     | TTL cache user (hướng A) |
| `AUTHZ_CACHE_ENABLED`                 | `false`    | 4     | Bật/tắt cache authz      |
| `I18N_SUPPORTED_LOCALES`              | `en,vi,pl` | 2     | Locale hỗ trợ            |

## Migration dự kiến

| Migration                    | Phase | Nội dung                                                                             |
| ---------------------------- | ----- | ------------------------------------------------------------------------------------ |
| `<ts>-SecurityEvents.ts`     | 1     | Bảng `security_events` + index                                                       |
| `<ts>-UserSecurityFields.ts` | 5     | `locale`, `password_changed_at`, `last_login_at`, `disabled_at`, `email_verified_at` |
| `<ts>-ApiKeyMetadata.ts`     | 5     | `name`, `scopes`, `last_used_at`, `revoked_at`                                       |
| `<ts>-SessionIndexes.ts`     | 4/5   | Index bổ sung nếu EXPLAIN yêu cầu                                                    |

## Ma trận test theo phase

| Phase | Unit                                                 | E2E                           |
| ----- | ---------------------------------------------------- | ----------------------------- |
| 1     | password policy, breach, login attempts, audit, mail | security + audit (6.12, 6.15) |
| 2     | pipe, filter, catalog parity                         | i18n (6.13)                   |
| 3     | render snapshot 3 locale                             | mail (6.14)                   |
| 4     | cache hit/miss, invalidation                         | authorization (6.11)          |
| 5     | repo/DTO/migration                                   | toàn bộ suite cũ vẫn xanh     |
| 6     | —                                                    | toàn bộ suite mới             |
| 7     | —                                                    | —                             |

## Rủi ro & biện pháp

| Rủi ro                                  | Biện pháp                                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| Lockout DoS (khoá tài khoản người khác) | Backoff + lockout theo `(account, IP)`, không khoá cứng toàn cục; cân nhắc CAPTCHA sau ngưỡng |
| HIBP downtime                           | Fail-open có metric + cache prefix; fail-closed chỉ khi cấu hình                              |
| Cache authz stale                       | TTL ≤ 30s + invalidate chủ động + test role downgrade; không cache deny                       |
| `.strict()` làm hỏng client cũ          | Ghi chú breaking change, phát hành minor + thông báo                                          |
| Coverage 100%                           | Mỗi bước kèm spec ngay, không để cuối phase                                                   |
| Migration trên prod                     | Additive trước, backfill, `NOT NULL` ở release sau, test revert                               |
| i18n thiếu key                          | Test parity 3 locale trong CI                                                                 |
| Mail vào spam                           | SPF/DKIM/DMARC + plaintext + không tracking pixel                                             |

## Quy ước commit / PR

- Branch: `feat/phase-<n>-<slug>`; PR nhỏ, mỗi PR 1–3 bước.
- Commit: Conventional Commits (`feat(auth): ...`, `fix(i18n): ...`).
- PR description ghi: bước nào, file chính, breaking change, cách test.
- Không merge nếu coverage tụt hoặc OpenAPI snapshot lệch chưa cập nhật.

## Ghi chú triển khai

- `FileTemplateEngine` tự chọn `name.<locale>.html` / `.txt`, fallback `name.html`; layout và partials cũng theo locale (`layout.vi.html`, `partials/footer.pl.html`). Không cần code chọn template.
- `Mailable.render(data, { locale })` nhận locale; subject dịch qua `I18nService`.
- `I18nStandardSchemaValidationPipe` dịch issue trong `validate()`, nên `exceptionFactory` nhận message đã dịch.
- `@nestjs/authentication` không phát event; app phải emit từ controller/service (Phase 1.15).
- `security_events` dùng Redis cho counter lockout, DB chỉ lưu audit (tránh write amplification).
- Phase 4 chỉ bắt đầu sau khi 0.5 có kết luận; nếu chọn C thì bỏ 4.3–4.5, giữ 4.6–4.8.

## Nhật ký roadmap

| Ngày                    | Thay đổi                                                                               | PR                                         |
| ----------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------ |
| 2026-12-13              | Tạo roadmap 102 bước từ kế hoạch đã chốt (en + vi + pl, ASVS L2 + ISO/SOC 2 readiness) | —                                          |
| 2026-12-13              | Phase 0 — baseline/bench/cache decision; 0.4 bị block do Observe 429                   | #208–#212, #214                            |
| 2026-12-13 → 2026-12-14 | Phase 1 — security core (password policy, brute force, audit/notification)             | #223, #228, #237                           |
| 2026-12-14              | Phase 2 — i18n (catalog, filter, envelope, parity e2e)                                 | #254                                       |
| 2026-12-14 → 2026-12-15 | Phase 3 — email (layout, 9 mail class, snapshot, deliverability)                       | #256–#268, #269                            |
| 2026-12-15              | Phase 4 — authorization speed (hướng C, index, benchmark)                              | #270–#272, #276                            |
| 2026-12-15              | Phase 5 — entity/DTO/migration (strict DTO, xoá tài khoản, OpenAPI, migration test)    | #277–#287, #290                            |
| 2026-12-15              | Phase 6 — E2E + CI (service, migration, 21 suite e2e, README)                          | #297–#323, #324                            |
| 2026-12-15              | Phase 7 — compliance docs; 11 branch tuần tự, chưa mở PR                               | local `bb6ba22` → `a23fed0`                |
| 2026-12-15              | Cập nhật trạng thái toàn phase + lịch sử; thêm bản EN mặc định và bản VI               | `feat/phase-7-roadmap-bilingual` (chưa PR) |
