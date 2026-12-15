# Rà soát truy cập (Quản trị viên và Nhân viên)

> Phase 7.6 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Quy trình này định nghĩa cách rà soát các role đặc quyền (`admin`, `staff`),
> bằng chứng sử dụng và cách xử lý khoảng trống. Đây là quy trình thủ công cho
> đến khi có báo cáo tự động/endpoint phê duyệt lại.

## Phạm vi

- Role trên `users.roles`: `admin`, `staff`, `customer` (xem `users.roles.ts`).
- Hành động chỉ admin: `PATCH /users/:id/roles`, `DELETE /users/:id` và mọi
  ability đi qua `UserPolicy.before()` (`users.policy.ts`).
- Hành động staff: `GET /users`, `GET /users/:id` (`UserPolicy.viewAll`/`view`).
- Credential liên quan: API key đang hoạt động và scope, session/refresh token,
  trạng thái MFA.
- Rà soát sự kiện đổi role, đổi MFA, vòng đời API key, vô hiệu/xóa tài khoản và
  bất thường đăng nhập qua `security_events`.

## Chu kỳ và chủ sở hữu

| Cuộc rà soát                        | Tần suất        | Chủ sở hữu                        | Trigger rà soát đột xuất                                        |
| ----------------------------------- | --------------- | --------------------------------- | --------------------------------------------------------------- |
| Rà soát toàn bộ tài khoản đặc quyền | Hàng quý        | Security owner + Quản lý kỹ thuật | Nhân sự admin/staff mới, offboarding, thay đổi tổ chức          |
| Rà soát thay đổi role               | Hàng tháng      | Backend maintainer                | Bất kỳ sự kiện `auth.roles.changed`                             |
| Rà soát API key/credential          | Hàng tháng      | Backend maintainer                | `auth.api_key.created`, `auth.api_key.revoked`, nghi ngờ lộ key |
| Rà soát theo sự cố                  | Theo từng sự cố | Incident commander                | SEV-1/SEV-2 theo runbook 7.5                                    |

## Bằng chứng cần thu thập

1. **Danh sách role hiện tại** — export `users` gồm `id`, email, roles,
   `disabled_at`, `deleted_at`, `last_login_at`. Không export password hash.
2. **Audit event** — truy vấn `security_events` trong khoảng rà soát:
   - `auth.roles.changed` (metadata có `roles` và `actorId`),
   - `auth.api_key.created`, `auth.api_key.revoked`,
   - `auth.mfa.enrolled`, `auth.mfa.disabled`, `auth.mfa.verification_failed`,
   - `auth.account.disabled`, `auth.account.deleted`,
   - `auth.sign_in.succeeded`, `auth.sign_in.failed`,
   - `auth.sign_out_everywhere`.
     Retention là 90 ngày (`AUTH_SECURITY_EVENTS_RETENTION_DAYS`), nên export bằng
     chứng vào ticket trước khi bị purge.
3. **Credential đang hoạt động** — với mỗi tài khoản đặc quyền: session còn
   hiệu lực, refresh-token family, API key (chỉ tên/scope/expiry, không lấy
   hash), trạng thái MFA.
4. **Ngữ cảnh thay đổi** — liên kết mỗi thay đổi role với ticket/PR khi có thể;
   xác nhận actor có quyền cấp role đó.

Lưu bằng chứng trong ticket riêng tư, không dùng issue public. Không sao chép
email thô, token hoặc audit row vào chat; chỉ tham chiếu user id.

## Checklist rà soát

Với mỗi `admin`:

- [ ] Có chủ sở hữu nghiệp vụ và lý do giữ `admin`.
- [ ] Đã enroll MFA; nếu chưa, mở item khắc phục (chính sách bắt buộc là gap).
- [ ] Đăng nhập gần đây trong khoảng mong đợi; tài khoản cũ bị vô hiệu/xóa.
- [ ] Mọi API key có owner, scope tối thiểu và hạn hết hạn.
- [ ] Thay đổi role trong kỳ khớp yêu cầu đã phê duyệt.
- [ ] Không có tài khoản dùng chung/service giữ `admin` ngoại lệ chưa ghi nhận.

Với mỗi `staff`:

- [ ] Có chủ sở hữu nghiệp vụ và lý do giữ `staff`.
- [ ] Chỉ cần đọc danh sách user; nếu không, hạ xuống `customer`.
- [ ] Nên bật MFA; đã rà lịch sử đăng nhập.
- [ ] Không có API key với scope tương đương write/delete nếu chưa biện minh.

Với sự kiện đổi role:

- [ ] Actor là admin tại thời điểm đổi.
- [ ] Danh tính tài khoản đích được xác nhận ngoài app.
- [ ] Thay đổi khớp ticket; thay đổi bất thường xử lý như sự cố bảo mật (7.5).

## Khắc phục và theo dõi

| Phát hiện                            | Hành động                                                       | Hạn                |
| ------------------------------------ | --------------------------------------------------------------- | ------------------ |
| Tài khoản đặc quyền lạ/cũ            | Vô hiệu qua luồng hiện có, sau đó điều tra                      | Trong ngày (SEV-2) |
| Admin/staff thiếu MFA                | Enroll MFA; theo dõi gap chính sách bắt buộc                    | 7 ngày             |
| API key rộng/cũ                      | Revoke qua `DELETE /auth/api-keys/:id`, cấp lại scope tối thiểu | 7 ngày             |
| `roles.changed` bất thường           | Mở sự cố, bảo toàn bằng chứng, rotate credential                | Ngay lập tức       |
| Bằng chứng sắp tới hạn purge 90 ngày | Export vào ticket rà soát                                       | Trước khi purge    |

Ghi trong ticket: ngày, người rà soát, người phê duyệt, khoảng thời gian, số
tài khoản theo role, phát hiện, owner/hạn xử lý và link PR/ticket khắc phục.
Chỉ đóng rà soát khi mọi phát hiện SEV-2 được xử lý hoặc được Security owner
chấp nhận ngoại lệ.

## Tham chiếu code/bằng chứng

- Role: `src/modules/users/users.roles.ts`, `src/modules/users/users.types.ts`
- Policy: `src/modules/users/users.policy.ts`
- Route/event đổi role: `src/modules/users/controllers/users.controller.ts`
- Tên event ổn định: `src/modules/auth/events/security-events.ts`
- Lưu audit: `src/modules/auth/entities/security-event.entity.ts`,
  `src/modules/auth/services/security-events.service.ts`
- Job retention: `src/modules/auth/jobs/security-events-retention.job.ts`
- Test phân quyền: `test/authorization.e2e-spec.ts`

## Khoảng trống

- Chưa có báo cáo role đặc quyền tự động hoặc nhắc lịch định kỳ.
- Chưa có chính sách bắt buộc MFA theo role; MFA mới chỉ là tính năng.
- Chưa có luồng tự phê duyệt lại quyền; bằng chứng nằm trong ticket.
- Chưa có job purge API key hết hạn/revoked (xem 7.4).
