# OWASP ASVS 5.0 Level 2 — ma trận kiểm soát

> Phase 7.1 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Phạm vi: backend NestJS trong repo này (API, auth, config, CI). Không bao gồm
> hạ tầng ngoài repo (WAF/CDN, TLS termination, backup PostgreSQL/Redis, nhà
> cung cấp mail, trình duyệt người dùng) trừ khi có bằng chứng cấu hình trong
> code/CI.
>
> Cách đọc cột **Status**:
>
> - `Đáp ứng`: có kiểm soát trong code/config/CI và có test hoặc bằng chứng chạy được.
> - `Một phần`: có kiểm soát nhưng còn khoảng trống đã ghi rõ.
> - `Không áp dụng`: control không thuộc bề mặt của ứng dụng này.
> - `Kế hoạch`: chưa triển khai.

## V2 — Authentication

| ID     | Control (tóm tắt)                                              | Status   | Evidence                                                                                                                                                                                                                                                                                                                                                                      | Owner           |
| ------ | -------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| V2.1.1 | Chính sách mật khẩu có độ dài tối thiểu và không yếu hơn chuẩn | Đáp ứng  | `src/config/password-policy.config.ts` (mặc định min 12, max 128, floor 8); `src/modules/auth/services/password-policy.service.ts`; env `AUTH_PASSWORD_MIN_LENGTH/MAX_LENGTH` trong `src/config/env.validation.ts`, `.env.example`; test `password-policy.config.spec.ts`, `password-policy.service.spec.ts`.                                                                 | Backend         |
| V2.1.2 | Cho phép mật khẩu dài, không giới hạn thấp bất thường          | Đáp ứng  | Max mặc định 128, chấp nhận tối đa 1024 qua env (`password-policy.config.ts`); kiểm tra độ dài theo Unicode code point sau NFKC (`password-policy.service.ts`).                                                                                                                                                                                                               | Backend         |
| V2.1.3 | Không cắt/truncate mật khẩu ngoài giới hạn đã công bố          | Đáp ứng  | Không trim nội dung mật khẩu; chỉ từ chối khoảng trắng đầu/cuối và kiểm tra min/max (`password-policy.service.ts`); sign-in normalize NFKC trước verify (`credentials.service.ts`).                                                                                                                                                                                           | Backend         |
| V2.1.7 | Kiểm tra mật khẩu bị lộ/breach                                 | Đáp ứng  | `src/modules/auth/services/breach-check.service.ts` (k-anonymity HIBP range API, SHA-1 prefix/suffix, cache Redis, timeout, fail-open/fail-closed); `k-anonymity-digest.ts`; config `AUTH_PASSWORD_BREACH_*`; test `breach-check.service.spec.ts`.                                                                                                                            | Backend         |
| V2.2.1 | Chống tự động hóa/brute force                                  | Đáp ứng  | `src/modules/auth/services/login-attempts.service.ts` (đếm theo account+IP, backoff, lockout, phát hiện credential stuffing theo IP, fail-open khi Redis lỗi); `src/config/login-attempts.config.ts`; controller trả 429 + `Retry-After` (`auth.controller.ts`); e2e `test/security.e2e-spec.ts`.                                                                             | Backend         |
| V2.2.2 | MFA cho ngữ cảnh nhạy cảm / tài khoản có đặc quyền             | Một phần | Có TOTP MFA, recovery code, passkey, magic link (`src/modules/auth/controllers/mfa.controller.ts`, `passkey.controller.ts`, `magic-link.controller.ts`, `test/auth-mfa.e2e-spec.ts`, `test/auth-passkey.e2e-spec.ts`); route nhạy cảm có thể yêu cầu MFA. Chưa có chính sách bắt buộc MFA cho mọi admin/staff.                                                                | Backend/Product |
| V2.2.3 | Thông báo sự kiện xác thực quan trọng                          | Đáp ứng  | Mail cảnh báo đăng nhập mới/thiết bị mới, đổi mật khẩu, đổi email, tài khoản bị khóa, tạo API key (`src/modules/auth/services/security-notifications.service.ts`, `src/modules/auth/listeners/account-notifications.listener.ts`, `src/mail/mails/*.ts`); test listener/service và `test/mail.e2e-spec.ts`.                                                                   | Backend         |
| V2.5.2 | Không tiết lộ sự tồn tại tài khoản qua phản hồi                | Một phần | Quên mật khẩu luôn trả 202 như nhau (`test/security.e2e-spec.ts`); sign-in sai trả `invalid_credentials` chung (`auth.controller.ts`). Đổi email trả `409 Email address unavailable` chung cho địa chỉ đã tồn tại và lỗi unique (`me.controller.ts`, `users.repository.ts`) — không lộ địa chỉ nào thuộc ai nhưng xác nhận địa chỉ không dùng được; cần review UX/compliance. | Backend         |
| V2.5.6 | Khôi phục mật khẩu an toàn                                     | Đáp ứng  | Token reset qua mail, hết hạn, không đốt token khi mật khẩu mới bị từ chối bởi policy/breach (`password-reset.handler.ts`, `account-mail.service.ts`); policy áp dụng khi reset/đổi mật khẩu (`credentials.service.ts`, route change/reset).                                                                                                                                  | Backend         |
| V2.7.2 | Out-of-band/MFA authenticator có bảo vệ                        | Đáp ứng  | TOTP secret mã hóa, recovery code hash, giới hạn lần thử MFA, route MFA-required từ chối API key (`mfa-flow.spec.ts`, `test/auth-mfa.e2e-spec.ts`).                                                                                                                                                                                                                           | Backend         |
| V2.8.4 | Recovery code một lần, chống đoán                              | Đáp ứng  | Recovery code dùng một lần rồi reuse bị từ chối (`test/auth-mfa.e2e-spec.ts`); mã lưu dạng hash trong DB (`src/modules/auth/*mfa*`, migration/entities MFA).                                                                                                                                                                                                                  | Backend         |

## V3 — Session Management

| ID     | Control (tóm tắt)                                          | Status  | Evidence                                                                                                                                                                                                                                                                                           | Owner   |
| ------ | ---------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| V3.2.1 | Tạo session token mới khi đăng nhập                        | Đáp ứng | `@nestjs/authentication` SignInService tạo session; e2e đăng nhập/đăng xuất/rotation (`test/auth.e2e-spec.ts`, `test/auth-sessions.e2e-spec.ts`, `test/auth-tokens.e2e-spec.ts`).                                                                                                                  | Backend |
| V3.2.2 | Session token có entropy/độ ngẫu nhiên đủ                  | Đáp ứng | Session/token do `@nestjs/authentication` cấp phát (không tự sinh token yếu); refresh token rotation + reuse detection (`test/auth-tokens.e2e-spec.ts`).                                                                                                                                           | Backend |
| V3.3.1 | Logout/invalidation hủy session phía server                | Đáp ứng | Sign-out thu hồi session hiện tại, sign-out-everywhere thu hồi mọi session (`auth.controller.ts`, `test/auth-sessions.e2e-spec.ts`).                                                                                                                                                               | Backend |
| V3.3.2 | Timeout tuyệt đối và idle                                  | Đáp ứng | `AUTH_SESSION_ABSOLUTE_TTL=7d`, `AUTH_SESSION_IDLE_TTL=1d` (`src/config/auth.config.ts`); e2e idle/absolute TTL (`test/auth-sessions.e2e-spec.ts`).                                                                                                                                                | Backend |
| V3.4.1 | Cookie session có thuộc tính bảo mật                       | Đáp ứng | Cookie `HttpOnly` session do `@nestjs/authentication`; cấu hình `cookie.secure/sameSite/path/domain` (`auth.config.ts`, `env.validation.ts`); CSRF double-submit (`src/common/setup/csrf.setup.ts`, `test/csrf.e2e-spec.ts`).                                                                      | Backend |
| V3.5.2 | Đổi mật khẩu/khôi phục làm mất hiệu lực session cũ phù hợp | Đáp ứng | Đổi mật khẩu giữ session hiện tại, thu hồi session khác (`credentials.service.ts`, `auth.controller.ts`, roadmap 1.7); reset mật khẩu cập nhật `password_changed_at` và revoke theo luồng hiện có (`password-reset.handler.ts`); test `test/auth.e2e-spec.ts`, `test/security-events`/audit flows. | Backend |
| V3.6.1 | Người dùng xem và thu hồi session đang hoạt động           | Đáp ứng | `GET /auth/sessions`, `DELETE /auth/sessions/:id`, sign-out-everywhere (`auth.controller.ts`); e2e `test/auth-sessions.e2e-spec.ts`.                                                                                                                                                               | Backend |

## V4 — Access Control

| ID     | Control (tóm tắt)                                           | Status  | Evidence                                                                                                                                                                             | Owner   |
| ------ | ----------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- |
| V4.1.1 | Thực thi kiểm soát truy cập ở tầng tin cậy                  | Đáp ứng | Guard mặc định qua auth stack + `@nestjs/authorization`; controller dùng `@Can*`/policy (`auth-stack.module.ts`, `app.module.ts`, `users/controllers/*.ts`, `authorization` module). | Backend |
| V4.1.3 | Nguyên tắc deny-by-default                                  | Đáp ứng | Auth stack đăng ký guard toàn cục; route công khai phải khai báo `@Public()` (`auth-stack.module.ts`, `auth.controller.ts`).                                                         | Backend |
| V4.2.1 | Kiểm soát truy cập theo vai trò/quyền ở từng route nhạy cảm | Đáp ứng | Policy/role cho user admin/staff/customer (`src/modules/users/users.policy.ts`, `users.controller.ts`); matrix e2e `test/authorization.e2e-spec.ts`.                                 | Backend |
| V4.2.2 | Phân biệt 401 và 403                                        | Đáp ứng | Không có session → 401, không đủ quyền → 403 (`test/authorization.e2e-spec.ts`, filter trả envelope chuẩn).                                                                          | Backend |
| V4.3.3 | Tài khoản bị vô hiệu/xóa không tiếp tục dùng quyền cũ       | Đáp ứng | Session của account đã xóa bị 401; role đổi trong DB có hiệu lực ngay trên session cũ (`test/authorization.e2e-spec.ts`, quyết định Phase 4 không cache authz).                      | Backend |

## V5 — Validation, Encoding, and Sanitization

| ID      | Control (tóm tắt)                                      | Status  | Evidence                                                                                                                          | Owner   |
| ------- | ------------------------------------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------- | ------- |
| V5.1.1  | Kiểm tra đầu vào phía server bằng schema               | Đáp ứng | Zod DTO + `LocalizedZodValidationPipe` (`src/common/pipes/localized-zod-validation.pipe.ts`, DTO auth/users).                     | Backend |
| V5.1.3  | Từ chối dữ liệu ngoài schema / mass assignment         | Đáp ứng | `.strict()` cho DTO auth/users; e2e field lạ trả 400 `validation.unrecognized_keys` (`test/security.e2e-spec.ts`, Phase 5.7/5.8). | Backend |
| V5.1.4  | Giới hạn độ dài/kích thước trường                      | Đáp ứng | Giới hạn độ dài DTO, body limit, pagination limit 1-100 (`test/security.e2e-spec.ts`, DTO users/auth, `main`/platform defaults).  | Backend |
| V5.3.3  | Không dùng dữ liệu không tin cậy để sinh SQL trực tiếp | Đáp ứng | TypeORM repository/query builder với tham số; không có SQL string ghép từ input người dùng trong luồng auth/users.                | Backend |
| V5.3.10 | Bảo vệ CSRF cho luồng dựa cookie                       | Đáp ứng | `setupCsrf` bật double-submit cookie CSRF (`src/common/setup/csrf.setup.ts`, `csrf.config.ts`); e2e `test/csrf.e2e-spec.ts`.      | Backend |

## V6 — Cryptography

| ID     | Control (tóm tắt)                                           | Status   | Evidence                                                                                                                                                                                                                                                     | Owner       |
| ------ | ----------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| V6.2.1 | Dùng thuật toán băm mật khẩu phù hợp                        | Đáp ứng  | `PasswordHasher` từ `@nestjs/authentication` (scrypt theo package) dùng cho đăng ký/đổi/reset mật khẩu (`credentials.service.ts`); rehash khi tham số yếu hơn (`needsRehash`).                                                                               | Backend     |
| V6.2.2 | Secret/key không hard-code                                  | Đáp ứng  | Secret đọc từ env (`JWT_SECRET`, `TOTP_ENCRYPTION_KEYS`, DB/Redis/mail secrets); validate bởi `env.validation.ts`; `.env` bị ignore.                                                                                                                         | Backend     |
| V6.2.5 | Không log hoặc lưu plaintext secret                         | Đáp ứng  | Logger redacts `password/token/secret/authorization/cookie/hash/credential/api-key/session` (`src/config/logger.config.ts`); security event metadata redact (`security-events.service.ts`, `auth-security.listener.ts`); audit e2e `test/audit.e2e-spec.ts`. | Backend     |
| V6.3.1 | Token ngẫu nhiên/khóa API không lưu plaintext khi không cần | Đáp ứng  | API key chỉ trả secret một lần; DB lưu hash SHA-256 (`api-keys.repository.ts`, `test/api-keys.e2e-spec.ts`); refresh/reset/email/magic tokens do `@nestjs/authentication` quản lý.                                                                           | Backend     |
| V6.4.2 | Key mã hóa TOTP được quản lý qua cấu hình                   | Một phần | `TOTP_ENCRYPTION_KEYS` hỗ trợ xoay vòng khóa (env/config auth). Chưa có quy trình rotation/runbook tự động (xem 7.5/7.6).                                                                                                                                    | Backend/Ops |

## V7 — Error Handling and Logging

| ID     | Control (tóm tắt)                                    | Status  | Evidence                                                                                                                                                                                                                            | Owner   |
| ------ | ---------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| V7.1.2 | Không lộ stack trace/dữ liệu nhạy cảm trong lỗi HTTP | Đáp ứng | `I18nExceptionFilter` trả envelope `ApiError` với message từ catalog, không dùng message gốc của exception (`src/common/filters/i18n-exception.filter.ts`); OpenAPI mô tả `ApiError` (`openapi.setup.spec.ts`).                     | Backend |
| V7.1.4 | Có log sự kiện bảo mật/audit                         | Đáp ứng | `security_events` entity/repo/service/listener; event types ổn định; retention job 90 ngày (`src/modules/auth/events/*`, `listeners/auth-security.listener.ts`, `jobs/security-events-retention.job.ts`, `test/audit.e2e-spec.ts`). | Backend |
| V7.2.1 | Log không chứa credential/session token              | Đáp ứng | Redaction ở logger và security event metadata (xem V6.2.5); tests khẳng định không có secret trong audit row.                                                                                                                       | Backend |
| V7.4.1 | Có request correlation id                            | Đáp ứng | `request-id.middleware.ts` gắn `x-request-id` và dùng trace id khi có Observe; e2e `test/request-id.e2e-spec.ts`; response envelope có `requestId`.                                                                                 | Backend |

## V8 — Data Protection

| ID     | Control (tóm tắt)                 | Status   | Evidence                                                                                                                                                                                                                     | Owner       |
| ------ | --------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| V8.1.1 | Chỉ lưu dữ liệu cần thiết         | Một phần | Password hash, token hash, metadata tối thiểu cho session/API key/audit; audit redact secret. Cần rà lại dữ liệu log/backup ngoài app (Phase 7.4).                                                                           | Backend/Ops |
| V8.2.1 | Bảo vệ dữ liệu nhạy cảm khi lưu   | Đáp ứng  | Mật khẩu băm; API key hash; TOTP secret mã hóa; recovery code hash; session/token do package quản lý.                                                                                                                        | Backend     |
| V8.3.4 | Có khả năng xóa/ẩn danh tài khoản | Một phần | `DELETE /me` thu hồi session/token/MFA/passkey/API key và ẩn danh user (`me.controller.ts`, `users.repository.ts`, Phase 5.10); `docs/security/data-retention.md` ghi khoảng trống (tombstone purge, token cleanup, backup). | Backend     |
| V8.3.5 | Có chính sách lưu trữ/thời hạn    | Một phần | Bản nháp `docs/security/data-retention.md`; job purge `security_events`; TTL session/refresh/token/magic link cấu hình. Chưa có chính sách backup/log/provider đầy đủ.                                                       | Backend/Ops |

## V9 — Communication

| ID     | Control (tóm tắt)                              | Status   | Evidence                                                                                                                                                                                                    | Owner   |
| ------ | ---------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| V9.1.1 | TLS cho kết nối ra/vào ở môi trường production | Một phần | App hỗ trợ HTTPS proxy/cookie secure; cấu hình DB `DATABASE_SSL*`, Redis TLS qua URL cấu hình; production TLS termination nằm ngoài repo. Cần xác nhận hạ tầng khi deploy.                                  | Ops     |
| V9.2.2 | Kết nối máy chủ mail được cấu hình an toàn     | Một phần | SMTP transport cấu hình host/port/secure/auth (`mail.config.ts`); tài liệu deliverability SPF/DKIM/DMARC (`docs/security/email-deliverability.md`). Không có bằng chứng hạ tầng SMTP production trong repo. | Ops     |
| V9.3.3 | Header bảo mật HTTP                            | Đáp ứng  | `app.useSecurityHeaders(securityHeadersConfig)` (`src/main.ts`, `src/config/security.config.ts`); e2e `test/security.e2e-spec.ts`.                                                                          | Backend |

## V11 — Business Logic

| ID      | Control (tóm tắt)                          | Status  | Evidence                                                                                                                                       | Owner   |
| ------- | ------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| V11.1.4 | Giới hạn tốc độ cho chức năng nhạy cảm     | Đáp ứng | Throttler global + account limiter + login attempts/lockout (`throttler.config.ts`, `login-attempts.service.ts`, `test/security.e2e-spec.ts`). | Backend |
| V11.1.5 | Luồng nhạy cảm có kiểm soát chống lạm dụng | Đáp ứng | Lockout 429 có `Retry-After`, cooldown/guess limit magic link, MFA max attempts, CSRF, body size, strict DTO.                                  | Backend |
| V11.2.2 | Không rò rỉ trạng thái nội bộ qua lỗi      | Đáp ứng | Envelope lỗi chuẩn hóa; message từ catalog; không trả stack trace.                                                                             | Backend |

## V13 — API and Web Service

| ID      | Control (tóm tắt)                                  | Status  | Evidence                                                                                                                     | Owner   |
| ------- | -------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------- | ------- |
| V13.1.1 | API chỉ nhận encoding/body mong đợi và có giới hạn | Đáp ứng | JSON body parser mặc định Nest/Express với kiểm soát kích thước; e2e body > 100kb bị 413 (`test/security.e2e-spec.ts`).      | Backend |
| V13.1.3 | API có schema/tài liệu cho request/response        | Đáp ứng | OpenAPI 3.1 sinh từ DTO/Zod, Scalar docs; snapshot/e2e `src/common/setup/openapi.setup.spec.ts`, `test/openapi.e2e-spec.ts`. | Backend |
| V13.2.1 | Endpoint nhạy cảm yêu cầu xác thực phù hợp         | Đáp ứng | Default deny; session/JWT/API key; MFA/passkey cho bước thứ hai; e2e auth/authorization/api-keys.                            | Backend |
| V13.2.2 | Phân quyền theo tài nguyên/hành động               | Đáp ứng | Role/policy cho user/admin routes; API key scopes/lifecycle; e2e authorization/api-keys.                                     | Backend |
| V13.4.1 | CORS được cấu hình rõ ràng                         | Đáp ứng | `cors.config.ts` + `setupCors`; e2e `test/cors.e2e-spec.ts`.                                                                 | Backend |

## V14 — Configuration

| ID      | Control (tóm tắt)                                           | Status   | Evidence                                                                                                                          | Owner          |
| ------- | ----------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| V14.1.1 | Build/deploy có kiểm soát chất lượng tự động                | Đáp ứng  | CI chạy typecheck/format/lint, unit+coverage, migrations, e2e, CodeQL, SonarQube; dependency review (`.github/workflows/ci.yml`). | DevEx/Security |
| V14.1.5 | Có cơ chế phát hiện lỗi cấu hình bảo mật trong pipeline     | Một phần | Có CodeQL/dep review/Sonar/lint; chưa có SAST policy riêng ngoài CodeQL/Sonar và chưa có DAST.                                    | DevEx/Security |
| V14.2.1 | Dependency được quản lý và cập nhật                         | Đáp ứng  | `package-lock.json`, Dependabot, dependency review action, npm audit advisory (`.github/dependabot.yml`, `ci.yml`).               | DevEx          |
| V14.2.2 | Không để secret/config nhạy cảm trong repo                  | Đáp ứng  | `.env.example` chỉ là mẫu; `.env` bị ignore; secret đọc từ env/runtime; gitleaks workflow (`.github/workflows/gitleaks.yml`).     | DevEx/Security |
| V14.3.2 | Header phản hồi bảo mật mặc định                            | Đáp ứng  | Security headers middleware + config + test (`security.config.ts`, `main.ts`, `test/security.e2e-spec.ts`).                       | Backend        |
| V14.4.1 | Mọi response lỗi có charset/type an toàn và không lộ nội bộ | Đáp ứng  | Nest JSON response + `ApiError` envelope; không trả stack trace/message gốc.                                                      | Backend        |

## Khoảng trống ưu tiên

1. **Bắt buộc MFA cho admin/staff**: hiện có khả năng MFA nhưng chưa có policy bắt buộc theo vai trò.
2. **Chính sách đổi email**: phản hồi 409 chung tránh lộ chủ sở hữu nhưng vẫn lộ trạng thái "không dùng được"; cần quyết định sản phẩm/compliance.
3. **Xóa dữ liệu sau khi xóa tài khoản**: cần purge tombstone/token đã hết hạn và quy trình backup/log theo 7.4.
4. **Quy trình vận hành**: chưa có runbook incident/rotation/access review (7.5/7.6/7.8).
5. **Bằng chứng hạ tầng**: TLS thực tế, SMTP production, backup/retention bên ngoài repo cần được bổ sung ở Phase 7.4/7.5/7.11.
