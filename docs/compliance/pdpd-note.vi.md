# Ghi chú PDPD — Nghị định 13/2023/NĐ-CP

> Phase 7.10 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Ghi chú này đối chiếu dữ liệu cá nhân do backend NestJS xử lý với Nghị định
> bảo vệ dữ liệu cá nhân (PDPD). Đây là ghi chú sẵn sàng kỹ thuật, **không phải
> tư vấn pháp lý**. Pháp chế/Quyền riêng tư phải xác nhận căn cứ xử lý, trigger
> DPIA, chuyển dữ liệu ra nước ngoài và thời hạn luật định.

## Phạm vi và vai trò

- **Bên kiểm soát**: tổ chức vận hành dịch vụ (không xác định bởi repo này).
- **Bên xử lý**: hạ tầng/nhà cung cấp xử lý thay bên kiểm soát (PostgreSQL,
  Redis, nhà cung cấp mail, OIDC, nền tảng log). Hợp đồng và vai trò nằm ngoài
  repo, cần lập danh mục riêng.
- **Chủ thể dữ liệu**: user đã đăng ký và người có dữ liệu trong log bảo mật
  (IP, user-agent) hoặc metadata gửi mail.

App không lưu CCCD/CMND, dữ liệu y tế, sinh trắc học, tài khoản tài chính, vị
trí chính xác hay dữ liệu trẻ em. Passkey dùng credential public-key WebAuthn;
private key nằm trên thiết bị client. Role và locale không phải dữ liệu cá nhân
khi đứng riêng, nhưng gắn với tài khoản định danh được.

## Danh mục dữ liệu cá nhân

| Dữ liệu                                                   | Nơi lưu                                                                         | Mục đích                                    | Căn cứ đề xuất                                            | Thời hạn / xóa                                                    | Ghi chú                                                     |
| --------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------- | ----------------------------------------------------------- |
| Địa chỉ email                                             | `users.email`                                                                   | Định danh, xác minh, thông báo bảo mật      | Thực hiện hợp đồng dịch vụ; đồng ý với thông báo tùy chọn | Đến khi xóa/ẩn danh; sau đó `deleted-<id>@invalid`                | Cần xác nhận đồng ý nếu có marketing (hiện không có)        |
| User id, role, locale, trạng thái                         | `users`                                                                         | Phân quyền, bản địa hóa, vòng đời tài khoản | Hợp đồng / lợi ích bảo mật hợp pháp                       | Đến khi xóa; tombstone chờ chốt TTL                               | Đổi role được audit                                         |
| Password hash                                             | `users.password_hash`                                                           | Xác thực                                    | Hợp đồng / nghĩa vụ bảo mật                               | Xóa khi `DELETE /me`                                              | scrypt; không lưu plaintext; coi là nhạy cảm về bảo mật     |
| Định danh ngoài (provider + subject id)                   | `user_identities`                                                               | Liên kết tài khoản OIDC                     | Đồng ý khi liên kết                                       | Xóa khi `DELETE /me`                                              | Chỉ tin email provider đã verify cho lần liên kết đầu       |
| Secret TOTP, hash recovery code                           | Bảng `mfa_*`                                                                    | MFA                                         | Đồng ý khi enroll                                         | Xóa khi tắt MFA hoặc xóa tài khoản                                | Secret mã hóa, code lưu hash                                |
| Session/refresh token, family                             | `sessions`, `refresh_tokens`                                                    | Duy trì đăng nhập                           | Hợp đồng                                                  | Session 7d tuyệt đối/1d idle; refresh 30d, family 90d             | Revoke khi sign-out/xóa/phát hiện replay                    |
| Hash API key, tên, scope, expiry, `last_used_at`          | `api_keys`                                                                      | Truy cập lập trình                          | Hợp đồng                                                  | Mặc định hết hạn 90d; dòng revoked giữ đến khi có job purge (gap) | Secret chỉ trả một lần, không lưu                           |
| Email token, magic link, state OIDC/passkey               | `email_tokens`, `magic_links*`, `oidc_logins`, `passkey_challenges`, `handoffs` | Luồng một lần                               | Hợp đồng                                                  | Vài phút đến 24h, dọn cơ hội                                      | Email token đang chờ chưa xóa khi xóa tài khoản (gap)       |
| Sự kiện bảo mật (user id, ip, user-agent, type, metadata) | `security_events`                                                               | Chống gian lận/lạm dụng, bằng chứng sự cố   | Lợi ích bảo mật hợp pháp / nghĩa vụ pháp lý               | 90 ngày, job purge hằng ngày                                      | Metadata đã redact; không có password/token                 |
| Bộ đếm đăng nhập sai / chống gửi trùng                    | Redis key                                                                       | Chống lạm dụng, dedupe thông báo            | Lợi ích bảo mật hợp pháp                                  | TTL 15 phút / 1 giờ / 24 giờ                                      | Key chứa email/IP chuẩn hóa hoặc user id + hash fingerprint |
| Log ứng dụng                                              | stdout / nền tảng log                                                           | Vận hành, debug, ứng phó sự cố              | Lợi ích hợp pháp                                          | Do nền tảng quyết định (**chưa chốt trong repo**)                 | Pino redact field giống credential                          |
| Nội dung/delivery metadata mail                           | Nhà cung cấp mail                                                               | Xác minh, reset, thông báo bảo mật          | Hợp đồng                                                  | Theo nhà cung cấp                                                 | App không lưu bản sao ngoài `.eml` dev                      |

## Quyền của chủ thể dữ liệu và cách thực hiện

PDPD trao các quyền gồm được thông báo, đồng ý/rút lại đồng ý, truy cập, chỉnh
sửa, xóa, hạn chế, phản đối, di chuyển dữ liệu, khiếu nại và yêu cầu bồi
thường. App hỗ trợ như sau:

| Quyền                   | Hỗ trợ hiện tại                                               | Khoảng trống / hành động                                                        |
| ----------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Được thông báo / đồng ý | Kỳ vọng có privacy notice từ bên vận hành, ngoài repo         | Thêm link từ app/site tới privacy notice; ghi nhận đồng ý nếu có xử lý tùy chọn |
| Truy cập / chỉnh sửa    | User đọc và cập nhật trường của mình qua route `/me`/users    | Chưa có export self-service cho audit/dữ liệu liên quan; xử lý qua ticket       |
| Xóa                     | `DELETE /me` ẩn danh và thu hồi mọi truy cập                  | Chưa xóa cứng tombstone/dọn token đang chờ (7.4)                                |
| Hạn chế / phản đối      | Có thể vô hiệu tài khoản; chưa có toggle self-service         | Định nghĩa quy trình operator và review pháp lý                                 |
| Di chuyển dữ liệu       | Chưa có endpoint export                                       | Cung cấp qua support đến khi triển khai                                         |
| Rút lại đồng ý          | Có thể tắt MFA, xóa passkey/API key; không có xử lý marketing | Ghi rõ phạm vi rút lại trong privacy notice                                     |

Yêu cầu đến qua kênh hỗ trợ/disclosure trong
[`SECURITY.md`](../../SECURITY.md) hoặc kênh quyền riêng tư của bên vận hành.
Xác minh dan tính ngoài app trước khi xử lý; không dùng response API để xác nhận
tài khoản tồn tại. Ghi ticket id, operator, thời điểm, user id và hệ thống đã
kiểm tra (xem [`docs/security/data-retention.md`](../security/data-retention.vi.md)).

## Đồng ý và giới hạn mục đích

- Tạo tài khoản và cung cấp dữ liệu được coi là cần thiết để cung cấp dịch vụ;
  xử lý tùy chọn nếu đưa vào sau này cần đồng ý riêng.
- Xác minh email chỉ chứng minh quyền sở hữu địa chỉ, **không phải** đồng ý
  marketing.
- Sự kiện bảo mật và bộ đếm lạm dụng chỉ dùng cho bảo mật, chống gian lận và
  bằng chứng sự cố. Không dùng cho analytics nếu chưa có căn cứ và thông báo mới.
- Backend hiện không có quảng cáo, profiling hay ra quyết định tự động. Nếu thêm,
  phải thực hiện DPIA và cập nhật ghi chú này.

## Lưu trữ, chuyển dữ liệu và sự cố

- Thời hạn lưu trữ theo bảng trên và
  [`docs/security/data-retention.md`](../security/data-retention.vi.md); TTL là mặc định và
  có thể bị biến môi trường ghi đè.
- Backup, nền tảng log, metrics/traces và retention của nhà cung cấp mail nằm
  **ngoài repo**, cần Ops/Legal tài liệu hóa.
- Có thể phát sinh chuyển dữ liệu ra nước ngoài qua nhà cung cấp DB/log/mail/OIDC.
  Cần danh mục chuyển dữ liệu và hợp đồng phù hợp ngoài repo.
- Khi xác nhận sự cố lộ dữ liệu cá nhân, theo
  [`docs/security/incident-response.md`](../security/incident-response.vi.md). Mục tiêu:
  thông báo cơ quan có thẩm quyền trong 72 giờ kể từ khi xác nhận và thông báo
  cá nhân bị ảnh hưởng trong thời gian hợp lý, theo xác nhận của Pháp chế.

## Khoảng trống cần đóng

1. Privacy notice/hồ sơ đồng ý và kênh tiếp nhận DSR do Legal/Privacy chủ trì.
2. Chốt TTL xóa cứng tombstone, token/key hết hạn và challenge; xóa email token
   đang chờ khi xóa tài khoản.
3. Luồng export dữ liệu và hạn chế/phản đối cho chủ thể dữ liệu.
4. Danh mục bên xử lý/chuyển dữ liệu và hợp đồng với DB, Redis, mail, OIDC, log.
5. Hồ sơ quyết định DPIA, xác nhận căn cứ xử lý và thời hạn báo cáo sự cố.
6. Bằng chứng từ hạ tầng production gắn vào evidence index (7.11).
