# Lưu giữ và xoá dữ liệu (bản nháp)

> Phase 5.12 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Đây là **bản nháp**: nó ghi lại những gì code đang thực sự lưu, thời hạn đang
> có và các khoảng trống còn phải chốt. Bản hoàn thiện cho Phase 7.4 sẽ bổ sung
> căn cứ pháp lý, thời hạn cho backup và quy trình do bộ phận hỗ trợ thực hiện.

## 1. Phạm vi

Tài liệu này nói về dữ liệu **ứng dụng tự lưu**:

- PostgreSQL: tài khoản, credential, phiên, token, API key, audit.
- Cache (Redis hoặc bộ nhớ trong tiến trình): đếm lần đăng nhập sai.
- Log: dòng Pino ghi ra stdout, nơi nền tảng thu gom.
- Mail: chỉ nội dung gửi đi; app không lưu hộp thư.

Ngoài phạm vi: backup của PostgreSQL, log của nhà cung cấp mail, quy định của
nền tảng chạy container. Phase 7.4 phải ghi rõ các mục đó.

## 2. Dữ liệu và thời hạn

Thời hạn dưới đây là giá trị mặc định trong code; biến môi trường tương ứng
có thể đổi mà không sửa tài liệu này.

| Dữ liệu                                | Nơi lưu                                               | Thời hạn / điều kiện                                  | Cách dọn                                                                         |
| -------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------- |
| Tài khoản đang hoạt động               | `users` (`email`, `roles`, `locale`, `password_hash`) | Đến khi tài khoản bị xoá                              | —                                                                                |
| Tài khoản đã xoá (tombstone)           | `users` với `deleted_at`                              | **Chưa có hạn** (xem mục 5)                           | `DELETE /me` ẩn danh hoá ngay; chưa có job xoá cứng                              |
| Identity ngoài (Google…)               | `user_identities`                                     | Trong lúc liên kết                                    | Xoá ngay khi xoá tài khoản, nên đăng nhập lại bằng identity đó tạo tài khoản mới |
| Phiên đăng nhập                        | `sessions`                                            | 7 ngày tuyệt đối, 1 ngày không hoạt động              | Xoá khi đăng xuất/xoá tài khoản; hàng hết hạn được dọn lười khi tạo phiên mới    |
| Refresh token                          | `refresh_tokens`, `refresh_token_families`            | 30 ngày mỗi token, 90 ngày tuyệt đối mỗi family       | Đánh dấu `revoked` khi đăng xuất/xoá; hàng hết hạn được dọn lười khi lưu token   |
| Token xác minh email                   | `email_tokens`                                        | 24 giờ                                                | Hết hạn thì bị dọn lười khi tạo token mới; **chưa xoá ngay khi xoá tài khoản**   |
| Token đặt lại mật khẩu                 | `email_tokens`                                        | 1 giờ                                                 | Như trên                                                                         |
| Magic link                             | `magic_links`, `magic_link_codes`                     | 15 phút                                               | Dọn lười khi tạo link/code mới, tối đa 10.000 hàng mỗi bảng                      |
| Handoff (chuyển phiên sang app)        | `handoffs`                                            | 2 phút (khi bật `AUTH_HANDOFF_ALLOWED_REDIRECT_URIS`) | Dọn lười như trên                                                                |
| State đăng nhập OIDC                   | `oidc_logins`                                         | 10 phút                                               | Dọn lười như trên                                                                |
| Challenge WebAuthn                     | `passkey_challenges`                                  | 5 phút                                                | Dọn lười như trên                                                                |
| Bí mật TOTP + mã khôi phục             | `mfa_authenticators`, `mfa_recovery_codes`            | Trong lúc MFA bật                                     | Xoá khi tắt MFA hoặc xoá tài khoản; mã khôi phục lưu dạng hash                   |
| Lần nhập MFA sai                       | `mfa_failures`                                        | Cửa sổ khoá 15 phút                                   | Dọn theo user sau mỗi lần kiểm tra                                               |
| Passkey                                | `passkeys`                                            | Đến khi người dùng gỡ                                 | Xoá khi xoá tài khoản                                                            |
| API key                                | `api_keys` (`hash`, `name`, `scopes`, `expires_at`)   | Hết hạn sau 90 ngày; hàng đã thu hồi vẫn còn          | Provider từ chối key hết hạn/thu hồi; **chưa có job xoá hàng cũ**                |
| Audit bảo mật                          | `security_events`                                     | **90 ngày** (`AUTH_SECURITY_EVENTS_RETENTION_DAYS`)   | Job chạy 03:00 hằng ngày; `ip`/`user_agent`/`metadata` đã redact secret          |
| Đếm đăng nhập sai, credential stuffing | Cache `login:*`, `stuffing:*`                         | 15 phút / 1 giờ theo TTL                              | TTL của cache; key chứa email đã chuẩn hoá và IP                                 |
| Log request/lỗi                        | stdout → nền tảng log                                 | Theo nền tảng (chưa chốt)                             | Pino redact `hash`, `credential`, `apiKey`, `session`, `passwd`                  |
| Nội dung mail                          | Nhà cung cấp SMTP/Resend                              | Theo nhà cung cấp                                     | App không lưu bản sao ngoài file `.eml` ở chế độ dev                             |

## 3. Khi tài khoản tự xoá (`DELETE /me`)

Luồng trong `MeController` chạy theo thứ tự fail-closed:

1. Xác minh mật khẩu; nếu tài khoản bật MFA thì phải xác minh thêm.
2. Kết thúc mọi phiên và refresh token (`signOutEverywhere`).
3. Tắt MFA: xoá TOTP secret và mã khôi phục.
4. Xoá từng passkey.
5. Thu hồi mọi API key (`revoked_at`), giữ hàng để còn lịch sử.
6. Ẩn danh hoá `users`: email thành `deleted-<id>@invalid`, `password_hash`,
   `roles`, `locale`, `last_login_at`, `email_verified(_at)` bị xoá;
   `deleted_at` và `disabled_at` được đặt.
7. Xoá `user_identities`, để identity ngoài không trỏ về tài khoản đã xoá.
8. Ghi `auth.account.deleted` vào audit.

Sau bước này, không còn credential dùng được. Phần còn lại là dấu vết:

- `security_events` giữ `user_id` (tài khoản chỉ bị xoá mềm) và biến mất theo
  thời hạn 90 ngày.
- `refresh_tokens`, `api_keys`, `email_tokens` còn hàng cũ cho tới lần dọn
  lười tiếp theo hoặc vô hạn (API key).
- Tombstone `users` không chứa PII trực tiếp, nhưng vẫn là một id tồn tại.

## 4. Khi người dùng không tự xoá được

Hiện chỉ có luồng tự phục vụ. Người dùng mất quyền truy cập cần bộ phận hỗ trợ
xác minh danh tính ngoài băng thông, rồi:

- Tạm thời: khoá tài khoản bằng `UsersRepository.disable` (chưa có route quản
  trị, sẽ bổ sung cùng quy trình xoá của staff).
- Vĩnh viễn: chạy cùng luồng ẩn danh hoá ở mục 3, nhưng qua một route quản trị
  có phân quyền và audit — **chưa có trong code**.

## 5. Khoảng trống phải chốt ở Phase 7.4

- **Thời hạn tombstone**: chọn mốc xoá cứng `users` (ví dụ 30 hoặc 90 ngày sau
  `deleted_at`) và job đi kèm; xoá cứng sẽ cascade `api_keys`,
  `refresh_tokens`, `email_tokens` và set `security_events.user_id = NULL`.
- **Job dọn định kỳ**: hiện chỉ audit có job. Token/phiên/API key hết hạn dựa
  vào "dọn lười" mỗi lần ghi, nên một tài khoản bị bỏ hoang có thể giữ hàng cũ
  lâu hơn thời hạn danh nghĩa. Cân nhắc một job đêm cho các bảng đó.
- **Xoá token đang chờ khi tài khoản bị xoá**: `email_tokens` có thể còn email
  cũ tới khi hết hạn; nên xoá ngay trong luồng `DELETE /me`.
- **API key đã thu hồi/hết hạn**: chốt thời hạn lưu lịch sử và job purge.
- **Log và backup**: chốt thời hạn theo nền tảng, cách xoá khi có yêu cầu, và
  ghi rõ backup có thể giữ dữ liệu lâu hơn DB chính.
- **Căn cứ pháp lý và ngoại lệ**: GDPR/PDPD, thời hạn lưu vì nghĩa vụ kế toán
  hoặc chống gian lận, và mẫu trả lời yêu cầu truy cập/xoá dữ liệu.
- **Kiểm chứng**: thêm test cho job xoá tombstone và cho việc xoá token đang
  chờ, song song với test migration ở `test/migrations.e2e-spec.ts`.
