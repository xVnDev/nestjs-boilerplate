# ISO/IEC 27001:2022 — Đối chiếu mức sẵn sàng (Phụ lục A)

> Phase 7.2 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Đây là **đối chiếu mức sẵn sàng**, không phải bằng chứng chứng nhận. Tài liệu
> ánh xạ các control Phụ lục A chọn lọc (trọng tâm A.5 Tổ chức, A.8 Công nghệ)
> với kiểm soát có trong repo/CI. Các quy trình ISMS ngoài repo (sổ đăng ký rủi
> ro, rà soát lãnh đạo, hợp đồng nhà cung cấp, an ninh vật lý, nhân sự) được đánh
> dấu là khoảng trống tổ chức.

## Giá trị trạng thái

- `Đáp ứng`: có kiểm soát kỹ thuật/quy trình trong repo/CI và có bằng chứng.
- `Một phần`: triển khai một phần; có ghi chú khoảng trống.
- `Tổ chức`: cần quy trình/ISMS ngoài code.
- `Kế hoạch`: chưa triển khai.

## A.5 — Kiểm soát tổ chức (chọn lọc)

| Phụ lục A | Control (tóm tắt)                                        | Trạng thái | Bằng chứng                                                                                                                                                                                                                      | Chủ sở hữu          |
| --------- | -------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| A.5.1     | Chính sách an toàn thông tin                             | Một phần   | Có chính sách bảo mật và quy tắc đóng góp (`SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`); chưa có bộ chính sách ISMS đầy đủ/hồ sơ phê duyệt phiên bản trong repo.                                                     | Security/Management |
| A.5.2     | Vai trò và trách nhiệm an toàn thông tin                 | Một phần   | Có luồng review/GitHub workflow; tài liệu compliance có cột owner. Chưa có RACI/sổ đăng ký vai trò ISMS chính thức trong repo.                                                                                                  | Management          |
| A.5.8     | An toàn thông tin trong quản lý dự án                    | Đáp ứng    | Roadmap có gate, quy ước PR/commit, CI gate (`docs/roadmap/auth-hardening.md`, `CONTRIBUTING.md`, `.github/workflows/ci.yml`).                                                                                                  | DevEx               |
| A.5.10    | Sử dụng chấp nhận được tài sản/thông tin                 | Tổ chức    | Không có chính sách sử dụng chấp nhận được trong repo; phụ thuộc chính sách công ty.                                                                                                                                            | HR/Management       |
| A.5.14    | Chuyển giao thông tin                                    | Một phần   | Luồng mail/auth dùng transport cấu hình và thông báo bảo mật (`src/config/mail.config.ts`, `docs/security/email-deliverability.md`); bằng chứng TLS/SMTP production nằm ngoài repo.                                             | Ops                 |
| A.5.15    | Kiểm soát truy cập                                       | Đáp ứng    | Authz deny-by-default, role/policy, session/JWT/API key (`src/modules/auth/auth-stack.module.ts`, `src/modules/users/users.policy.ts`, `test/authorization.e2e-spec.ts`).                                                       | Backend             |
| A.5.16    | Quản lý định danh                                        | Đáp ứng    | Vòng đời user, password/MFA/passkey/OIDC/magic-link, luồng xóa/ẩn danh tài khoản (`src/modules/users/*`, `src/modules/auth/*`, `test/auth*.e2e-spec.ts`).                                                                       | Backend             |
| A.5.17    | Thông tin xác thực                                       | Đáp ứng    | Password policy + breach check, MFA, recovery code, API key chỉ lưu hash (`src/modules/auth/services/password-policy.service.ts`, `breach-check.service.ts`, `api-keys.repository.ts`).                                         | Backend             |
| A.5.23    | An toàn thông tin cho dịch vụ đám mây                    | Tổ chức    | Không có danh mục nhà cung cấp cloud/mô hình trách nhiệm chia sẻ trong repo.                                                                                                                                                    | Ops/Management      |
| A.5.24    | Lập kế hoạch và chuẩn bị quản lý sự cố an toàn thông tin | Kế hoạch   | Chưa có runbook ứng phó sự cố; lên kế hoạch ở Phase 7.5 (`docs/security/incident-response.md`).                                                                                                                                 | Security/Ops        |
| A.5.25    | Đánh giá và quyết định sự kiện an toàn thông tin         | Kế hoạch   | Có audit event nhưng chưa có quy trình phân loại/mức độ/SLA (Phase 7.5).                                                                                                                                                        | Security/Ops        |
| A.5.28    | Thu thập bằng chứng                                      | Một phần   | Audit trail, log/artifact CI, snapshot OpenAPI, test migration/e2e là bằng chứng kỹ thuật (`src/modules/auth/services/security-events.*`, `.github/workflows/ci.yml`, `test/*e2e-spec.ts`); evidence index lên kế hoạch (7.11). | Security/DevEx      |
| A.5.33    | Bảo vệ hồ sơ                                             | Một phần   | Security event giữ 90 ngày (`src/modules/auth/jobs/security-events-retention.job.ts`); backup/legal-hold ngoài repo chưa được định nghĩa.                                                                                       | Backend/Ops         |

## A.8 — Kiểm soát công nghệ (chọn lọc)

| Phụ lục A | Control (tóm tắt)                               | Trạng thái | Bằng chứng                                                                                                                                                                                      | Chủ sở hữu       |
| --------- | ----------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| A.8.2     | Quyền truy cập đặc quyền                        | Một phần   | Có role admin/staff và policy route (`src/modules/users/users.roles.ts`, `users.policy.ts`); chưa có quy trình rà soát truy cập định kỳ (7.6).                                                  | Backend/Security |
| A.8.3     | Hạn chế truy cập thông tin                      | Đáp ứng    | Guard deny-by-default, API key có scope, kiểm tra policy theo route (`auth-stack.module.ts`, `api-key-auth.provider.ts`, `test/api-keys.e2e-spec.ts`, `test/authorization.e2e-spec.ts`).        | Backend          |
| A.8.5     | Xác thực an toàn                                | Đáp ứng    | Session/token, MFA/passkey/magic link, chống brute force, password policy (`src/config/auth.config.ts`, `src/modules/auth/*`, `test/security.e2e-spec.ts`).                                     | Backend          |
| A.8.8     | Quản lý lỗ hổng kỹ thuật                        | Một phần   | Dependency review, Dependabot, npm audit advisory, CodeQL, SonarQube (`.github/workflows/ci.yml`, `.github/dependabot.yml`); chưa có tài liệu SLA/patch.                                        | DevEx/Security   |
| A.8.9     | Quản lý cấu hình                                | Đáp ứng    | Env/config typed + validation, `.env.example`, CI checks (`src/config/*.ts`, `env.validation.ts`, `.env.example`, `.github/workflows/ci.yml`).                                                  | Backend/DevEx    |
| A.8.10    | Xóa thông tin                                   | Một phần   | Có xóa/ẩn danh tài khoản và thu hồi session/token/key (`me.controller.ts`, `users.repository.ts`); còn khoảng trống purge tombstone/token và xóa backup (`docs/security/data-retention.md`).    | Backend          |
| A.8.11    | Che giấu dữ liệu                                | Một phần   | Redact secret trong log/audit metadata (`src/config/logger.config.ts`, `security-events.service.ts`); chưa có chính sách masking PII chung cho export/support tooling.                          | Backend          |
| A.8.12    | Ngăn rò rỉ dữ liệu                              | Một phần   | Không lưu plaintext API key, có redaction, DTO strict, không log secret; chưa có DLP cho endpoint/backup.                                                                                       | Backend/Security |
| A.8.15    | Ghi log                                         | Đáp ứng    | Log có cấu trúc, request id, audit log security event (`src/common/middleware/request-id.middleware.ts`, `src/modules/auth/listeners/auth-security.listener.ts`, `security-events.service.ts`). | Backend          |
| A.8.16    | Hoạt động giám sát                              | Một phần   | Có tích hợp Observe và audit event (`src/main.ts`, config `@nestjs/observe`); cảnh báo/giám sát SOC ngoài repo chưa định nghĩa.                                                                 | Ops              |
| A.8.24    | Sử dụng mật mã                                  | Đáp ứng    | Băm mật khẩu, hash token/key, mã hóa TOTP secret, cấu hình hỗ trợ TLS (`credentials.service.ts`, `api-keys.repository.ts`, `auth.config.ts`, `typeorm.config.ts`).                              | Backend          |
| A.8.25    | Vòng đời phát triển an toàn                     | Đáp ứng    | Gate lint/type/test/coverage, e2e, migration test, review/CI (`.github/workflows/ci.yml`, cấu hình vitest, `test/migrations.e2e-spec.ts`).                                                      | DevEx            |
| A.8.26    | Yêu cầu bảo mật ứng dụng                        | Một phần   | Ma trận ASVS và roadmap định nghĩa yêu cầu (`docs/compliance/owasp-asvs-l2.md`, `docs/roadmap/auth-hardening.md`); quy trình yêu cầu bảo mật sản phẩm chính thức là cấp tổ chức.                | Product/Security |
| A.8.28    | Lập trình an toàn                               | Đáp ứng    | DTO strict, lỗi chuẩn hóa, không SQL thô từ input người dùng, CSRF/CORS/security headers/rate limit (`test/security.e2e-spec.ts`, `test/csrf.e2e-spec.ts`, `common/setup/*`).                   | Backend          |
| A.8.29    | Kiểm thử bảo mật trong phát triển và nghiệm thu | Đáp ứng    | Bộ unit/e2e/security/i18n/openapi/audit chạy trên CI với Postgres/Redis thật (`.github/workflows/ci.yml`, `test/*.e2e-spec.ts`).                                                                | QA/DevEx         |
| A.8.32    | Quản lý thay đổi                                | Một phần   | Có PR/CI workflow và migration; chưa có hồ sơ phê duyệt thay đổi/thay đổi khẩn cấp chính thức ngoài GitHub.                                                                                     | DevEx/Management |

## Khoảng trống cần đóng trước khi tuyên bố sẵn sàng

- Bổ sung incident response, access review, evidence index (7.5, 7.6, 7.11).
- Định nghĩa SLA vá lỗ hổng và chu kỳ rà soát truy cập đặc quyền.
- Bổ sung bằng chứng hạ tầng (TLS, backup, log retention, SMTP) và trách nhiệm cloud/nhà cung cấp.
- Hoàn thiện khoảng trống xóa dữ liệu lưu trữ (7.4).
