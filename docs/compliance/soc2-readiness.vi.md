# SOC 2 — Đối chiếu mức sẵn sàng (Trust Services Criteria)

> Phase 7.3 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Đây là **đối chiếu mức sẵn sàng**, không phải báo cáo kiểm toán. Tài liệu ánh
> xạ các tiêu chí SOC 2 chọn lọc (trọng tâm CC6 Kiểm soát truy cập logic/vật lý,
> CC7 Vận hành hệ thống, CC8 Quản lý thay đổi) với kiểm soát trong repo/CI. Các
> kiểm soát toàn tổ chức (nhân sự, quản lý nhà cung cấp, an ninh vật lý, truyền
> thông sự cố, giám sát production/on-call) được liệt kê là khoảng trống khi chưa
> có bằng chứng trong repo.

## Giá trị trạng thái

- `Đáp ứng`: có triển khai trong repo/CI và có bằng chứng.
- `Một phần`: đã triển khai nhưng thiếu quy trình/bằng chứng ngoài code.
- `Tổ chức`: cần quy trình ngoài repository này.
- `Kế hoạch`: chưa triển khai.

## CC6 — Kiểm soát truy cập logic và vật lý

| TSC   | Control (tóm tắt)                                          | Trạng thái | Bằng chứng                                                                                                                                                                                                                                                         | Chủ sở hữu       |
| ----- | ---------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- |
| CC6.1 | Bảo mật truy cập logic cho tài sản được bảo vệ             | Đáp ứng    | Guard deny-by-default, phân quyền role/policy, API key có scope, auth session/JWT/API key (`src/modules/auth/auth-stack.module.ts`, `src/modules/users/users.policy.ts`, `src/modules/auth/providers/api-key-auth.provider.ts`, `test/authorization.e2e-spec.ts`). | Backend          |
| CC6.2 | Đăng ký và cấp quyền người dùng                            | Đáp ứng    | Luồng đăng ký/đăng nhập, liên kết danh tính, endpoint gán role được bảo vệ bởi policy (`src/modules/auth/controllers/auth.controller.ts`, `src/modules/users/controllers/users.controller.ts`, tests).                                                             | Backend          |
| CC6.3 | Truy cập theo vai trò và đặc quyền tối thiểu               | Một phần   | Có role admin/staff/customer và kiểm tra theo route; chưa có rà soát truy cập định kỳ hoặc bắt buộc MFA cho admin (`users.roles.ts`, `test/authorization.e2e-spec.ts`; gap ở 7.6).                                                                                 | Backend/Security |
| CC6.6 | Bảo vệ trước mối đe dọa bên ngoài                          | Đáp ứng    | Password policy/breach check, throttle/lockout đăng nhập, CSRF, security headers, DTO strict, giới hạn kích thước request (`test/security.e2e-spec.ts`, `test/csrf.e2e-spec.ts`, `password-policy.service.ts`, `login-attempts.service.ts`).                       | Backend          |
| CC6.7 | Bảo vệ truyền dữ liệu/dữ liệu                              | Một phần   | App có cấu hình HTTPS/cookie/TLS và hash/mã hóa secret; bằng chứng TLS/SMTP/WAF production nằm ngoài repo (`auth.config.ts`, `typeorm.config.ts`, `docs/security/email-deliverability.md`).                                                                        | Ops              |
| CC6.8 | Kiểm soát chống phần mềm/thành phần độc hại hoặc trái phép | Đáp ứng    | Dependency review, Dependabot, CodeQL, SonarQube, lockfile/CI checks (`.github/workflows/ci.yml`, `.github/dependabot.yml`, `package-lock.json`).                                                                                                                  | DevEx/Security   |

## CC7 — Vận hành hệ thống

| TSC   | Control (tóm tắt)                                                    | Trạng thái | Bằng chứng                                                                                                                                                                                           | Chủ sở hữu   |
| ----- | -------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| CC7.1 | Phát hiện và giám sát thay đổi cấu hình/tài sản liên quan bảo mật    | Một phần   | Có CI, CodeQL, dependency review, migration test, audit event; giám sát/cảnh báo hạ tầng production nằm ngoài repo (`.github/workflows/ci.yml`, `test/migrations.e2e-spec.ts`, `security-events.*`). | DevEx/Ops    |
| CC7.2 | Giám sát thành phần hệ thống để phát hiện bất thường/sự kiện bảo mật | Một phần   | Có audit log security event, request ID, hook tích hợp Observe (`request-id.middleware.ts`, `auth-security.listener.ts`, config `observe`); chưa có ngưỡng cảnh báo/runbook.                         | Backend/Ops  |
| CC7.3 | Đánh giá sự kiện và sự cố bảo mật                                    | Kế hoạch   | Chưa có runbook phân loại/triage/SLA sự cố (Phase 7.5).                                                                                                                                              | Security/Ops |
| CC7.4 | Phản ứng sự cố bảo mật đã xác định                                   | Kế hoạch   | Chưa có playbook phản ứng/truyền thông/leo thang (Phase 7.5).                                                                                                                                        | Security/Ops |
| CC7.5 | Phục hồi sau sự cố và khôi phục dịch vụ                              | Kế hoạch   | Chưa có quy trình phục hồi/runbook/revoke (Phase 7.5).                                                                                                                                               | Security/Ops |

## CC8 — Quản lý thay đổi

| TSC   | Control (tóm tắt)                                         | Trạng thái         | Bằng chứng                                                                                                                                                                                                           | Chủ sở hữu       |
| ----- | --------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| CC8.1 | Thay đổi được phê duyệt, thiết kế, kiểm thử và chấp thuận | Đáp ứng (kỹ thuật) | Workflow PR/CI, gate kiểm thử, typed config, migration, unit/e2e/CodeQL/Sonar (`.github/workflows/ci.yml`, `CONTRIBUTING.md`, `test/*`, `src/typeorm/migrations/*`). Chính sách phê duyệt chính thức là cấp tổ chức. | DevEx/Management |

## Bằng chứng hỗ trợ

- Test auth/session/MFA/API key: `test/auth*.e2e-spec.ts`, `test/security.e2e-spec.ts`, `test/authorization.e2e-spec.ts`.
- Audit trail: `src/modules/auth/entities/security-event.entity.ts`, `services/security-events.service.ts`, `listeners/auth-security.listener.ts`, `test/audit.e2e-spec.ts`.
- Gate thay đổi/chất lượng: `.github/workflows/ci.yml`, `vitest.config*.ts`, script `package.json`.
- Bản nháp xử lý dữ liệu: `docs/security/data-retention.md`.

## Khoảng trống ưu tiên

- Runbook ứng phó sự cố và SLA (7.5).
- Quy trình rà soát truy cập và bằng chứng (7.6).
- Bằng chứng hạ tầng (TLS, monitoring/alert, backup, SMTP) (7.4/7.11).
- Evidence index liên kết control với artifact (7.11).
