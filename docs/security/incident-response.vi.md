# Runbook ứng phó sự cố

> Phase 7.5 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Runbook này định nghĩa cách phân loại, báo cáo, phân tích, cô lập và khôi phục
> sự cố bảo mật ảnh hưởng đến dịch vụ. Đây là runbook cấp ứng dụng; ownership hạ
> tầng/on-call phải được Ops phân công.

## Phạm vi

Bao gồm sự cố liên quan:

- Xâm phạm xác thực/phiên (chiếm tài khoản, refresh token bị đánh cắp, API key lộ, bypass MFA).
- Lộ credential (mật khẩu lộ, secret xuất hiện trong log, lộ JWT/TOTP key).
- Lạm dụng (brute force, credential stuffing, spam đăng ký/reset).
- Lộ hoặc sai toàn vẹn dữ liệu (PII user, audit log, đổi role trái phép, lỗi xóa).
- Suy giảm sẵn sàng/bảo mật ở endpoint auth quan trọng.

## Mức độ nghiêm trọng

| Mức độ             | Ví dụ                                                                                      | Phản hồi ban đầu                               | Tần suất cập nhật |
| ------------------ | ------------------------------------------------------------------------------------------ | ---------------------------------------------- | ----------------- |
| SEV-1 Nghiêm trọng | Đang có chiếm tài khoản, lộ secret production, bypass auth, xác nhận rò rỉ dữ liệu         | 15 phút (giờ hành chính) / 30 phút (ngoài giờ) | Mỗi 30-60 phút    |
| SEV-2 Cao          | Lỗ hổng có thể khai thác chưa bị khai thác, hoạt động admin bất thường, lạm dụng diện rộng | 1 giờ                                          | Mỗi 2-4 giờ       |
| SEV-3 Trung bình   | Lạm dụng hạn chế, đợt tấn công thất bại tăng đột biến, bug bảo mật không nhạy cảm          | 1 ngày làm việc                                | Hàng ngày         |
| SEV-4 Thấp         | Khoảng trống hardening, gap tài liệu/kiểm soát, cấu hình sai rủi ro thấp                   | 3 ngày làm việc                                | Khi cần           |

## Kênh báo cáo

- **Báo cáo lỗ hổng riêng tư**: `hi@vndev.top` (theo `SECURITY.md`).
- **Kênh sự cố nội bộ**: tạo ticket/chat sự cố riêng tư (Ops xác định kênh chuẩn; không dùng GitHub issue public cho lỗ hổng đang hoạt động).
- **Leo thang**: Maintainer backend -> Security owner -> Ops/on-call -> Legal/Privacy khi có dữ liệu cá nhân bị ảnh hưởng.

Không đăng secret, token, email người dùng hoặc audit row thô lên issue public.

## Checklist phản hồi đầu (0-30 phút)

1. **Xác nhận** báo cáo và chỉ định incident commander (IC).
2. **Phân loại mức độ** theo bảng trên.
3. **Bảo toàn bằng chứng**: request id, timestamp (UTC), endpoint bị ảnh hưởng, account id (không phải password/token), audit event liên quan.
4. **Cô lập** lạm dụng đang diễn ra trước khi phân tích sâu.
5. **Mở hồ sơ sự cố** với timeline, owner, trạng thái, thời điểm cập nhật tiếp theo.

## Phân tích và bằng chứng

Chỉ thu thập dữ liệu cần thiết:

- Bằng chứng API/request: `x-request-id`, status, endpoint, thời gian UTC.
- Audit row: `security_events` theo user id/type/khoảng thời gian.
- Log app: lọc theo request id; xác nhận secret đã bị redact.
- Cấu hình/phiên bản: commit SHA đang deploy, môi trường, feature flag/env (không sao chép giá trị secret).

Vị trí code/bằng chứng hữu ích:

- Request correlation: `src/common/middleware/request-id.middleware.ts`
- Schema/service audit: `src/modules/auth/entities/security-event.entity.ts`, `src/modules/auth/services/security-events.service.ts`
- Listener security event: `src/modules/auth/listeners/auth-security.listener.ts`, `src/modules/auth/listeners/account-notifications.listener.ts`
- Job retention: `src/modules/auth/jobs/security-events-retention.job.ts`

## Playbook cô lập

### 1) Tài khoản bị xâm phạm

- Đăng xuất mọi nơi: `POST /auth/sign-out-everywhere` (hoặc runbook admin/support nếu user không xác thực được).
- Revoke API key của user; rotate key bị lộ.
- Yêu cầu reset mật khẩu và enroll lại MFA nếu nghi ngờ lộ secret MFA.
- Rà `security_events` cho sign-in, đổi password/email/MFA/API key.

### 2) Lộ API key / JWT secret / TOTP encryption key

- **API key**: revoke key bị ảnh hưởng (`DELETE /auth/api-keys/:id` hoặc thao tác repo khi xử lý sự cố), thông báo owner, cấp key mới.
- **JWT secret (`JWT_SECRET`)**: rotate secret, deploy, vô hiệu session/token hiện có theo hành vi auth package; buộc đăng nhập lại.
- **TOTP encryption key (`TOTP_ENCRYPTION_KEYS`)**: rotate theo cấu hình key list, kiểm tra decrypt/enroll, chỉ yêu cầu enroll lại MFA khi xác nhận bị lộ.
- **Credential DB/Redis/mail**: rotate trong secret manager, restart service, rà log truy cập ở provider.

Không commit secret đã rotate. Chỉ ghi key id/tên và thời điểm rotate.

### 3) Đột biến brute force / credential stuffing

- Xác nhận hành vi 429/lockout và header `Retry-After`.
- Siết `AUTH_LOGIN_MAX_ATTEMPTS`, `AUTH_LOGIN_LOCKOUT_TTL`, `THROTTLE_*`, hoặc chặn tạm dải IP tại edge/WAF.
- Kiểm tra audit event `auth.sign_in.failed` có reason lockout.
- Không tắt fail-open breach check trừ khi IC chỉ đạo.

### 4) Dependency hoặc đường code có lỗ hổng

- Tạo branch/PR sửa riêng tư.
- Thêm regression test trước release khi có thể.
- Chạy `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`.
- Với lỗi auth nghiêm trọng, deploy hotfix và backport nếu cần.

### 5) Sự cố xóa dữ liệu / yêu cầu privacy

- Theo [`docs/security/data-retention.md`](./data-retention.md).
- Xác nhận đã ẩn danh và revoke; ghi ticket và bằng chứng.
- Leo thang Legal/Privacy nếu là yêu cầu theo quy định hoặc có deadline.

## Truyền thông

- Nội bộ: mức độ, tác động, trạng thái cô lập, ETA tiếp theo.
- Thông báo user: bắt buộc khi xác nhận xâm phạm tài khoản/dữ liệu; phối hợp Legal/Privacy/Product.
- Công bố công khai: sau khi có fix/giảm thiểu, phát hành advisory không có chi tiết khai thác cho đến khi user có thể cập nhật.

## Khôi phục và đóng sự cố

1. Xác nhận đường khai thác đã đóng và có regression test.
2. Rotate credential/key bị ảnh hưởng.
3. Xác nhận tín hiệu monitoring/audit về baseline.
4. Ghi timeline, root cause, tác động khách hàng, hành động khắc phục.
5. Liên kết hồ sơ sự cố với PR/commit và evidence index (Phase 7.11).

## Hành động sau sự cố

- Thêm/điều chỉnh phát hiện (alert, audit event, metric, test).
- Rà soát truy cập tài khoản admin/staff bị ảnh hưởng (Phase 7.6).
- Cập nhật runbook này và trạng thái roadmap khi control thay đổi.
