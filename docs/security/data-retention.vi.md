# Lưu giữ và xóa dữ liệu (Bản nháp)

> Phase 7.4 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Tài liệu này mô tả ứng dụng lưu dữ liệu gì, giữ bao lâu theo code/cấu hình
> hiện tại, cách xóa, và cách xử lý yêu cầu xóa. Đây là **bản nháp**: căn cứ pháp
> lý, lưu trữ backup và lưu trữ log production cần quyết định ở cấp tổ chức.

## Phạm vi

Dữ liệu ứng dụng quản lý:

- PostgreSQL: tài khoản, credential, phiên, token, API key, audit event.
- Redis/cache dùng chung: bộ đếm đăng nhập sai và khóa chống gửi trùng thông báo.
- Log: log JSON Pino ra stdout (nền tảng thu gom/lưu trữ).
- Mail: gửi qua transport; app không lưu bản sao nội dung, trừ file `.eml` local ở môi trường dev.

Ngoài phạm vi (Ops/Legal phải tài liệu hóa): backup PostgreSQL, snapshot Redis,
log/bounce của nhà cung cấp mail, log nền tảng, lưu trữ metrics/traces.

## Danh mục dữ liệu và thời hạn lưu giữ

Mặc định dưới đây lấy từ code/cấu hình. Biến môi trường có thể thay đổi.

| Dữ liệu                                                           | Nơi lưu                                    | Thời hạn / điều kiện                                                 | Cách dọn                                                                                                 |
| ----------------------------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Tài khoản đang hoạt động (`email`, role, locale, `password_hash`) | `users`                                    | Đến khi xóa tài khoản hoặc admin xử lý                               | —                                                                                                        |
| Tombstone tài khoản đã xóa (đã ẩn danh)                           | dòng `users` có `deleted_at`               | **Chưa có TTL xóa cứng** (gap)                                       | `DELETE /me` ẩn danh ngay; chưa có job purge                                                             |
| Danh tính ngoài (Google, v.v.)                                    | `user_identities`                          | Khi còn liên kết                                                     | Xóa khi `DELETE /me`; đăng nhập lại cùng identity sẽ tạo tài khoản mới                                   |
| Phiên đăng nhập                                                   | `sessions`                                 | 7 ngày tuyệt đối, 1 ngày idle (`AUTH_SESSION_ABSOLUTE_TTL/IDLE_TTL`) | Revoke khi sign-out/xóa; dòng hết hạn được dọn cơ hội khi tạo phiên mới                                  |
| Refresh token/family                                              | `refresh_tokens`, `refresh_token_families` | Token 30 ngày, family tuyệt đối 90 ngày (`AUTH_REFRESH_TOKEN_*`)     | Revoke khi sign-out/xóa/reuse detection; dòng hết hạn dọn cơ hội khi cấp token mới                       |
| Token xác minh email                                              | `email_tokens`                             | 24 giờ                                                               | Dọn cơ hội khi hết hạn; **chưa xóa rõ ràng khi xóa tài khoản** (gap)                                     |
| Token đặt lại mật khẩu                                            | `email_tokens`                             | 1 giờ                                                                | Như trên                                                                                                 |
| Magic link/code                                                   | `magic_links`, `magic_link_codes`          | 15 phút (`AUTH_MAGIC_LINK_TTL/CODE_TTL`)                             | Dọn cơ hội, tối đa 10.000 dòng mỗi bảng                                                                  |
| Trạng thái handoff                                                | `handoffs`                                 | 2 phút (`AUTH_HANDOFF_TTL`)                                          | Dọn cơ hội                                                                                               |
| Trạng thái đăng nhập OIDC                                         | `oidc_logins`                              | 10 phút                                                              | Dọn cơ hội                                                                                               |
| Challenge WebAuthn                                                | `passkey_challenges`                       | 5 phút                                                               | Dọn cơ hội                                                                                               |
| Secret TOTP/recovery code                                         | `mfa_authenticators`, `mfa_recovery_codes` | Khi MFA còn bật                                                      | Xóa khi tắt MFA hoặc xóa tài khoản; recovery code lưu dạng hash                                          |
| Lỗi MFA                                                           | `mfa_failures`                             | Cửa sổ khóa 15 phút (`AUTH_MFA_LOCKOUT_WINDOW`)                      | Dọn khi kiểm tra theo user                                                                               |
| Passkey                                                           | `passkeys`                                 | Đến khi user xóa hoặc xóa tài khoản                                  | Xóa khi `DELETE /me`                                                                                     |
| API key                                                           | `api_keys` (`hash`, tên, scope, expiry)    | Mặc định hết hạn sau 90 ngày; dòng revoked còn giữ                   | Provider từ chối key hết hạn/revoked; **chưa có job purge dòng cũ** (gap)                                |
| Sự kiện audit bảo mật                                             | `security_events`                          | **90 ngày** (`AUTH_SECURITY_EVENTS_RETENTION_DAYS`)                  | Cron 03:00 mỗi ngày xóa dòng cũ hơn cutoff (`security-events-retention.job.ts`)                          |
| Bộ đếm đăng nhập sai / stuffing                                   | Cache key `login:*`, `stuffing:*`          | TTL 15 phút / 1 giờ                                                  | TTL cache tự hết hạn; key chứa email đã chuẩn hóa và IP đã chuẩn hóa                                     |
| Chống gửi trùng thông báo thiết bị mới                            | Cache key `auth:new-sign-in:*`             | TTL 24 giờ                                                           | TTL cache; lưu user id + hash fingerprint                                                                |
| Cooldown mail xác minh                                            | Cache key `auth:email-verification:*`      | 60 giây                                                              | TTL cache                                                                                                |
| Log request/ứng dụng                                              | stdout / nền tảng log                      | Theo nền tảng (**chưa chốt trong repo**)                             | Pino redact secret (`password/token/secret/authorization/cookie/hash/credential/api-key/session/passwd`) |
| Nội dung mail                                                     | Nhà cung cấp SMTP/Resend                   | Theo nhà cung cấp                                                    | App không lưu bản sao ngoài file `.eml` dev                                                              |

## Luồng xóa tài khoản (`DELETE /me`)

Triển khai: `src/modules/users/controllers/me.controller.ts`.

Luồng fail-closed chạy theo thứ tự:

1. Xác minh mật khẩu hiện tại; yêu cầu xác minh MFA nếu tài khoản bật MFA.
2. Thu hồi mọi session và refresh-token family (`signOutEverywhere`) và xóa cookie.
3. Tắt MFA (xóa TOTP secret và recovery code).
4. Xóa mọi passkey.
5. Thu hồi mọi API key đang hoạt động (`revoked_at`), giữ dòng để có lịch sử.
6. Ẩn danh dòng `users` (soft delete): đặt `deleted_at`/`disabled_at`, đổi email
   thành `deleted-<id>@invalid`, xóa `password_hash`, `roles`, `locale`,
   `last_login_at`, `email_verified(_at)`.
7. Xóa `user_identities` để đăng nhập ngoài không thể resolve về tài khoản đã xóa.
8. Phát sự kiện audit `auth.account.deleted` (có `apiKeysRevoked`, không có email).

Sau bước này không còn credential nào xác thực được tài khoản. Dấu vết còn lại:
`security_events` (giữ user id đến khi hết hạn retention), API key đã revoke,
refresh token/session đã revoke, và có thể còn email token đang chờ đến lần dọn cơ hội.

## Quy trình xử lý yêu cầu xóa (thủ công, đến khi có admin flow)

1. **Xác minh danh tính người yêu cầu** ngoài app (ticket hỗ trợ, email đã biết,
   hoặc quy trình pháp lý). Không dùng phản hồi API để xác nhận tài khoản tồn tại.
2. **Nếu user còn xác thực được**: hướng dẫn gọi `DELETE /me` với mật khẩu +
   MFA/xác nhận theo yêu cầu.
3. **Nếu user không xác thực được**: operator chạy cùng luồng ẩn danh qua runbook
   admin/support (endpoint admin tương lai). Ghi ticket id, operator, thời điểm,
   user id bị ảnh hưởng vào ticket nội bộ.
4. **Thu hồi truy cập đang hoạt động**: xác nhận session/refresh token/API key đã revoke.
5. **Kiểm tra kho dữ liệu**:
   - PostgreSQL: dòng user đã ẩn danh (email `deleted-*`, có `deleted_at`).
   - Redis: entry session/token hết hạn tự nhiên; chỉ can thiệp thủ công khi có sự cố.
   - Log/backup/nhà cung cấp mail: theo quy trình lưu trữ của nền tảng (gap).
6. **Phản hồi** theo SLA do Legal/Privacy quyết định (khuyến nghị: xác nhận trong
   3 ngày làm việc, hoàn tất trong 30 ngày trừ khi luật yêu cầu khác).
7. **Lưu bằng chứng**: ticket, user id đã ẩn danh, ngày hoàn tất, hệ thống đã kiểm tra.

## Khoảng trống và quyết định cần chốt

- **TTL tombstone**: chốt thời gian xóa cứng/purge cho `users` đã ẩn danh (ví dụ
  30/90 ngày sau `deleted_at`) và cascade cleanup các dòng liên quan.
- **Job purge token/API key**: thêm dọn định kỳ cho `refresh_tokens`,
  `email_tokens`, `api_keys`, `sessions` đã hết hạn/revoked.
- **Xóa email token đang chờ khi xóa tài khoản**: xóa `email_tokens` trong luồng `DELETE /me`.
- **Backup/log/nhà cung cấp**: định nghĩa lưu trữ và xử lý yêu cầu xóa cho backup
  PostgreSQL, nền tảng log, metrics/traces, và nhà cung cấp mail.
- **Căn cứ pháp lý và SLA**: xác nhận áp dụng PDPD/GDPR, căn cứ xử lý, thông
  báo/đồng ý, SLA DSR, và ngoại lệ (gian lận, kế toán, legal hold).
- **Test xác minh**: thêm test cho purge tombstone và cleanup token đang chờ khi triển khai.

## Tham chiếu

- Roadmap: [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md)
- Luồng xóa: `src/modules/users/controllers/me.controller.ts`
- User repository: `src/modules/users/users.repository.ts`
- Job retention security event: `src/modules/auth/jobs/security-events-retention.job.ts`
- Test migration: `test/migrations.e2e-spec.ts`
