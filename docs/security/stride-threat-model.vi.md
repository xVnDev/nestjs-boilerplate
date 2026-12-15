# Mô hình hóa mối đe dọa STRIDE — Xác thực

> Phase 7.9 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Tài liệu này chỉ phủ bề mặt xác thực: đăng nhập, quên/đặt lại mật khẩu, MFA,
> API key, OIDC và passkey. Tài liệu ghi lại kiểm soát hiện có và rủi ro còn lại;
> không khẳng định mọi mối đe dọa đã được loại bỏ.

## Phương pháp và ranh giới tin cậy

Các nhóm STRIDE:

- **S**poofing — giả danh user, provider hoặc dịch vụ.
- **T**ampering — sửa dữ liệu đang truyền hoặc đang lưu.
- **R**epudiation — hành động không để lại hồ sơ có thể quy trách nhiệm.
- **I**nformation disclosure — lộ secret hoặc dữ liệu cá nhân.
- **D**enial of service — làm cạn kiệt endpoint hoặc tài khoản.
- **E**levation of privilege — có quyền vượt role của tài khoản.

Ranh giới tin cậy:

1. Browser/client → API (HTTP công khai; cookie, bearer token, API key).
2. API → PostgreSQL/Redis (credential store, token, audit, bộ đếm).
3. API → nhà cung cấp mail / OIDC / client WebAuthn (định danh ngoài).
4. CI/deployment → runtime (secret, cấu hình, artifact phát hành).

Tài sản: password hash, session/refresh token, secret TOTP và recovery code,
vật liệu passkey, secret API key, `users.roles`, audit event và secret production
(`JWT_SECRET`, `TOTP_ENCRYPTION_KEYS`, credential DB/Redis/mail).

## Đăng nhập

| STRIDE | Mối đe dọa                              | Kiểm soát hiện có                                                             | Trạng thái / rủi ro còn lại                                            | Bằng chứng                                                                             |
| ------ | --------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| S      | Credential stuffing / brute force       | Đếm theo account+IP, backoff/lockout, throttler toàn cục, 429 + `Retry-After` | Fail-open khi Redis lỗi đã được ghi rõ; WAF/edge nằm ngoài repo        | `login-attempts.service.ts`, `throttler.config.ts`, `test/security.e2e-spec.ts`        |
| S      | Dò tồn tại tài khoản                    | Đăng nhập sai trả lỗi chung `invalid_credentials`                             | Đổi email vẫn trả 409 xác nhận địa chỉ không dùng được (xem gap ASVS)  | `auth.controller.ts`, `me.controller.ts`                                               |
| S      | Dùng lại mật khẩu bị lộ                 | HIBP k-anonymity, cache Redis, áp policy khi reset/đổi                        | Chế độ fail-open/closed cấu hình được; cần quyết định vận hành         | `breach-check.service.ts`, `password-policy.service.ts`                                |
| T      | Sửa request đăng nhập / mass assignment | DTO Zod strict, kiểm tra kiểu/định dạng, giới hạn kích thước body             | Không có trong phạm vi app                                             | `dto/sign-in.dto.ts`, `test/security.e2e-spec.ts`                                      |
| T      | CSRF trên session cookie                | Double-submit CSRF cho route dùng cookie, cấu hình SameSite                   | Đăng nhập không dùng cookie để xác thực; CSRF áp dụng cho route sau đó | `csrf.setup.ts`, `test/csrf.e2e-spec.ts`                                               |
| R      | "Tôi không đăng nhập"                   | Audit `auth.sign_in.succeeded/failed` kèm ip/user-agent; mail thiết bị mới    | Audit giữ 90 ngày; không có export SIEM trong repo                     | `security-events.ts`, `auth-security.listener.ts`, `security-notifications.service.ts` |
| I      | Lộ mật khẩu/token trong log             | Pino redact key giống credential; redact metadata audit                       | Thời gian lưu log nền tảng nằm ngoài repo                              | `logger.config.ts`, `security-events.service.ts`                                       |
| I      | Lộ password hash                        | scrypt qua `@nestjs/authentication`, rehash khi tham số yếu                   | Kiểm soát truy cập DB là bằng chứng hạ tầng                            | `credentials.service.ts`, `auth.config.ts`                                             |
| D      | Cạn kiệt endpoint đăng nhập             | Throttler + lockout + cache counter                                           | Chặn IP phân tán ở edge chưa có bằng chứng                             | `test/rate-limit.e2e-spec.ts`                                                          |
| E      | Chèn role lúc đăng nhập                 | Role lấy từ DB, không từ request; DTO strict chặn field lạ                    | Không có trong phạm vi app                                             | `test/authorization.e2e-spec.ts`, `users.policy.ts`                                    |

## Quên / đặt lại mật khẩu

| STRIDE | Mối đe dọa                         | Kiểm soát hiện có                                                                              | Trạng thái / rủi ro còn lại                                  | Bằng chứng                                                                      |
| ------ | ---------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| S      | Attacker reset tài khoản khác      | Token chỉ gửi tới email đã xác minh; dùng một lần, TTL ngắn                                    | Xâm phạm hộp thư nằm ngoài phạm vi app                       | `account-mail.service.ts`, `password-reset.handler.ts`, `test/mail.e2e-spec.ts` |
| S      | Dò tài khoản qua forgot            | Luôn trả cùng response `202`                                                                   | Không có trong phạm vi app                                   | `test/security.e2e-spec.ts`                                                     |
| T      | Phát lại/sửa token                 | Email token dùng một lần, hết hạn; policy + breach check trước khi tiêu thụ token              | Email token đang chờ chưa xóa khi xóa tài khoản (7.4)        | `password-reset.handler.ts`, `data-retention.md`                                |
| R      | Reset không để lại dấu             | Audit `auth.password.reset`                                                                    | Giữ 90 ngày; export khi điều tra                             | `security-events.ts`, `test/audit.e2e-spec.ts`                                  |
| I      | Token/mật khẩu trong log hoặc mail | Redact; nội dung mail chỉ có link, không có mật khẩu                                           | File `.eml` chỉ ở dev; retention mail production do provider | `logger.config.ts`, `docs/security/email-deliverability.md`                     |
| D      | Spam mail reset                    | Cooldown xác minh/reset + throttler                                                            | Cooldown chỉ đặt sau khi transport chấp nhận gửi             | `account-mail.service.ts`, `throttler.config.ts`                                |
| E      | Mật khẩu yếu sau reset             | Policy + breach check áp dụng cho reset; cập nhật `password_changed_at` và revoke session khác | Chi tiết revoke phụ thuộc package/flow; có test auth         | `credentials.service.ts`, `test/auth.e2e-spec.ts`                               |

## MFA (TOTP, recovery code, route yêu cầu MFA)

| STRIDE | Mối đe dọa                  | Kiểm soát hiện có                                                                               | Trạng thái / rủi ro còn lại                         | Bằng chứng                                                           |
| ------ | --------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------------------- |
| S      | Dùng mật khẩu bị đánh cắp   | Xác minh TOTP và recovery code; route yêu cầu MFA từ chối API key                               | Chưa có chính sách bắt buộc MFA cho mọi admin/staff | `mfa.controller.ts`, `mfa-flow.spec.ts`, `test/auth-mfa.e2e-spec.ts` |
| S      | Thử recovery code hàng loạt | Code lưu hash, dùng một lần; giới hạn thất bại/cửa sổ khóa                                      | Chưa có alert riêng cho thử code                    | `mfa_recovery_codes`, `login-attempts.config.ts`                     |
| T      | Đánh cắp secret từ DB       | Secret TOTP mã hóa bằng key cấu hình; hỗ trợ rotate key                                         | Chưa có runbook rotate tự động (7.5/7.6)            | `auth.config.ts`, `mfa_authenticator.entity.ts`                      |
| R      | Đổi MFA không được log      | Event `mfa.enrollment_started/enrolled/enrollment_failed/verified/verification_failed/disabled` | Áp dụng retention 90 ngày                           | `security-events.ts`, `auth-security.listener.ts`                    |
| I      | Secret lộ trong log/audit   | Redact; metadata event không chứa secret                                                        | Caveat retention nền tảng như trên                  | `logger.config.ts`, `security-events.service.ts`                     |
| D      | Dồn xác minh MFA            | Giới hạn thất bại và cửa sổ khóa                                                                | Chặn edge vẫn nằm ngoài repo                        | `auth.config.ts`, `test/auth-mfa.e2e-spec.ts`                        |
| E      | API key bypass route MFA    | Route yêu cầu MFA từ chối xác thực API key                                                      | Chỉ áp dụng cho route được đánh dấu MFA-required    | `mfa-flow.spec.ts`, `auth-stack.module.ts`                           |

## API key

| STRIDE | Mối đe dọa                              | Kiểm soát hiện có                                               | Trạng thái / rủi ro còn lại                                                          | Bằng chứng                                              |
| ------ | --------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------- |
| S      | Replay key bị đánh cắp                  | Secret chỉ hiện một lần; DB lưu SHA-256; kiểm tra expiry/revoke | Dòng revoked/expired chưa bị purge (7.4)                                             | `api-keys.repository.ts`, `test/api-keys.e2e-spec.ts`   |
| T      | Chèn scope/tên                          | DTO strict, enum scope, giới hạn độ dài                         | Khi bỏ qua scopes, mặc định là cả `read` và `write` — nên khai báo tối thiểu rõ ràng | `api-key.dto.ts`, `api-key.types.ts`                    |
| R      | Không truy vết dùng key                 | Event `auth.api_key.created/revoked`, `last_used_at`, user id   | `last_used_at` chỉ cập nhật tối đa 1 lần/phút; không audit từng request              | `api-key.entity.ts`, `security-events.ts`               |
| I      | Secret trả về nhiều lần / lưu plaintext | Chỉ `CreatedApiKeyDto` có `key`; response list/get bỏ qua       | Log không được bắt response create                                                   | `api-key.dto.ts`, `logger.config.ts`                    |
| D      | Tạo nhiều key gây cạn kiệt              | Throttler toàn cục; mặc định hết hạn 90 ngày                    | Không có giới hạn số key active hoặc job purge                                       | `api-keys.controller.ts`, `data-retention.md`           |
| E      | Key `read` dùng để ghi                  | Provider API key kiểm tra scope; `read` chỉ GET/HEAD            | Key không cấp role admin/staff — role của user vẫn áp dụng                           | `api-key-auth.provider.ts`, `test/api-keys.e2e-spec.ts` |

## OIDC (đăng nhập/liên kết Google)

| STRIDE | Mối đe dọa                              | Kiểm soát hiện có                                                                                       | Trạng thái / rủi ro còn lại                                       | Bằng chứng                                          |
| ------ | --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------- |
| S      | Giả danh account qua provider           | Chỉ tin email provider đã xác minh; account local chưa verify phải đăng nhập bằng mật khẩu rồi liên kết | Chiếm tài khoản provider nằm ngoài phạm vi app                    | `account-linker.handler.ts`                         |
| S      | Login CSRF / state không khớp           | State/nonce do luồng OIDC của `@nestjs/authentication` xử lý; `oidc_logins` TTL ngắn                    | Cấu hình provider và allow-list redirect là bằng chứng deployment | `oidc.module.ts`, `auth.config.ts`                  |
| T      | Liên kết nhầm tài khoản                 | `linkTo` phải là user đang đăng nhập; conflict bị từ chối                                               | Không có trong phạm vi app                                        | `account-linker.handler.ts`                         |
| R      | Liên kết không được log                 | Sign-in/identity đi qua bus security event                                                              | Chưa có event type riêng `identity.linked` (gap)                  | `security-events.ts`                                |
| I      | Lộ profile                              | Chỉ dùng profile tối thiểu; redact audit                                                                | Cài đặt retention của provider nằm ngoài repo                     | `docs/security/data-retention.md`                   |
| D      | Cạn kiệt bảng state OIDC                | `oidc_logins` TTL ~10 phút + dọn cơ hội                                                                 | Chưa có giới hạn số dòng cứng                                     | `data-retention.md`                                 |
| E      | Email chưa verify được role staff/admin | Gán role vẫn chỉ admin; đăng nhập OIDC không đổi role                                                   | Vẫn cần rà soát role (7.6)                                        | `users.policy.ts`, `test/authorization.e2e-spec.ts` |

## Passkey / WebAuthn

| STRIDE | Mối đe dọa                 | Kiểm soát hiện có                                                | Trạng thái / rủi ro còn lại                                 | Bằng chứng                                               |
| ------ | -------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------- |
| S      | Phishing credential        | WebAuthn gắn với origin; đăng ký/xác thực dùng challenge         | Relying-party ID/origin là bằng chứng deployment            | `passkey.controller.ts`, `test/auth-passkey.e2e-spec.ts` |
| T      | Replay challenge           | Dòng `passkey_challenges` dùng một lần, TTL ngắn                 | Chưa có giới hạn số dòng cứng                               | `data-retention.md`                                      |
| R      | Đổi passkey không được log | Thay đổi MFA/passkey đi kèm security event (xem luồng MFA/route) | Chưa có event type riêng `passkey.registered/deleted` (gap) | `security-events.ts`, `passkey.controller.ts`            |
| I      | Lộ vật liệu credential     | Lưu public key/credential id; private key ở client; redact log   | Bảo mật thiết bị client nằm ngoài phạm vi                   | `passkey.entity.ts`, `logger.config.ts`                  |
| D      | Dồn challenge              | Challenge TTL ~5 phút + dọn cơ hội                               | Chưa có giới hạn riêng cho route passkey ngoài throttler    | `throttler.config.ts`                                    |
| E      | Passkey cấp thêm role      | Passkey chỉ xác thực user hiện có; role từ DB và policy          | Admin có passkey thì vẫn là admin — xem access review       | `users.policy.ts`, `test/authorization.e2e-spec.ts`      |

## Kiểm soát xuyên suốt

- Guard deny-by-default và ngoại lệ `@Public()`: `auth-stack.module.ts`.
- Schema strict và lỗi chuẩn hóa: `localized-zod-validation.pipe.ts`,
  `i18n-exception.filter.ts`.
- Security headers, CORS, CSRF, request id: `common/setup/*`, `main.ts`.
- Audit trail và retention 90 ngày: `security-events.*`,
  `security-events-retention.job.ts`.
- Chuỗi cung ứng CI: dependency review, artifact SBOM, CodeQL, SonarQube
  (`.github/workflows/ci.yml`).

## Rủi ro còn lại theo ưu tiên

1. Chưa bắt buộc MFA theo role cho admin/staff (7.6/access review).
2. Response đổi email vẫn xác nhận địa chỉ không dùng được (ASVS V2.5.2).
3. Chưa purge cứng tombstone, token hết hạn, API key, challenge passkey — mới
   chỉ dọn cơ hội (7.4).
4. Chưa có event type audit riêng cho liên kết OIDC và đổi passkey.
5. Thiếu bằng chứng deployment: TLS, WAF/edge rate limit, cấu hình provider,
   retention log/metric (7.11).
6. Chưa có DAST hoặc quét hồi quy threat-model tự động; CodeQL/Sonar chỉ là
   phân tích tĩnh.

## Chu kỳ rà soát

Xem lại mô hình khi luồng xác thực thay đổi, sau mọi sự cố SEV-1/SEV-2 và tại
mỗi kỳ rà soát truy cập hàng quý. Liên kết ticket rà soát và thay đổi kiểm soát
trong evidence index (7.11).
