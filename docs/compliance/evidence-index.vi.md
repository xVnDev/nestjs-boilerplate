# Chỉ mục bằng chứng

> Phase 7.11 của [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> Chỉ mục này liên kết từng nhóm kiểm soát với file, test, job CI hoặc runbook
> làm bằng chứng. Tài liệu cũng ghi lại rà soát cuối Phase 7 và các khoảng trống
> cần bằng chứng tổ chức/production.
>
> Quy ước: file tiếng Anh là phiên bản mặc định; file `*.vi.md` là bản dịch tiếng
> Việt của cùng một nội dung.

## Chỉ mục theo nhóm kiểm soát

| Nhóm kiểm soát                              | Tài liệu chính                                                                         | Bằng chứng code / cấu hình                                                                                                                                                 | Bằng chứng test / CI                                                                                      | Chủ sở hữu          |
| ------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------- |
| Xác thực (ASVS V2)                          | [Ma trận OWASP ASVS L2](./owasp-asvs-l2.md)                                            | `src/config/password-policy.config.ts`, `src/modules/auth/services/password-policy.service.ts`, `breach-check.service.ts`, `login-attempts.service.ts`, `mfa-flow.spec.ts` | `test/security.e2e-spec.ts`, `test/auth-mfa.e2e-spec.ts`, `test/auth.e2e-spec.ts`                         | Backend             |
| Quản lý phiên (ASVS V3)                     | [Ma trận OWASP ASVS L2](./owasp-asvs-l2.md)                                            | `src/config/auth.config.ts`, `auth-stack.module.ts`, `auth.controller.ts`                                                                                                  | `test/auth-sessions.e2e-spec.ts`, `test/auth-tokens.e2e-spec.ts`                                          | Backend             |
| Phân quyền (ASVS V4)                        | [Ma trận OWASP ASVS L2](./owasp-asvs-l2.md)                                            | `src/modules/auth/auth-stack.module.ts` (guard auth), `src/modules/users/users.policy.ts`, `users.roles.ts`                                                                | `test/authorization.e2e-spec.ts`, `test/api-keys.e2e-spec.ts`                                             | Backend             |
| Validation/encoding (ASVS V5)               | [Ma trận OWASP ASVS L2](./owasp-asvs-l2.md)                                            | `src/common/pipes/localized-zod-validation.pipe.ts`, DTO strict trong `src/modules/**/dto/`                                                                                | `test/validation.e2e-spec.ts`, `test/security.e2e-spec.ts`                                                | Backend             |
| Mật mã (ASVS V6)                            | [Ma trận OWASP ASVS L2](./owasp-asvs-l2.md)                                            | `src/config/logger.config.ts`, `api-keys.repository.ts`, `auth.config.ts`, `credentials.service.ts`                                                                        | `test/audit.e2e-spec.ts`, `test/api-keys.e2e-spec.ts`                                                     | Backend/Security    |
| Log/lỗi (ASVS V7)                           | [Ma trận OWASP ASVS L2](./owasp-asvs-l2.md)                                            | `src/common/filters/i18n-exception.filter.ts`, `request-id.middleware.ts`, `src/modules/auth/events/*`, `listeners/auth-security.listener.ts`                              | `test/audit.e2e-spec.ts`, `test/request-id.e2e-spec.ts`                                                   | Backend             |
| Bảo vệ dữ liệu (ASVS V8)                    | [Lưu giữ dữ liệu](../security/data-retention.vi.md), [Ghi chú PDPD](./pdpd-note.vi.md) | `src/modules/users/controllers/me.controller.ts`, `users.repository.ts`, `security-events-retention.job.ts`                                                                | `test/migrations.e2e-spec.ts`, `test/audit.e2e-spec.ts`                                                   | Backend/Legal       |
| Cấu hình API/vận chuyển (ASVS V9, V13, V14) | [Ma trận OWASP ASVS L2](./owasp-asvs-l2.md)                                            | `src/config/{app,cors,csrf,security,typeorm}.config.ts`, `src/common/setup/*`, `env.validation.ts`, `.env.example`                                                         | `test/security.e2e-spec.ts`, `test/cors.e2e-spec.ts`, `test/csrf.e2e-spec.ts`, `test/openapi.e2e-spec.ts` | Backend/DevEx       |
| ISO 27001 Phụ lục A                         | [Sẵn sàng ISO 27001](./iso-27001-readiness.md)                                         | `SECURITY.md`, `CONTRIBUTING.md`, `src/config/*`, `src/modules/auth/*`                                                                                                     | Các job CI dưới đây, unit/e2e, audit trail                                                                | Security/Management |
| SOC 2 TSC CC6/CC7/CC8                       | [Sẵn sàng SOC 2](./soc2-readiness.md)                                                  | `auth-stack.module.ts`, `users.policy.ts`, `src/main.ts` (Observe), `request-id.middleware.ts`                                                                             | `test/authorization.e2e-spec.ts`, `test/audit.e2e-spec.ts`, `.github/workflows/ci.yml`                    | Security/Ops        |
| Ứng phó sự cố                               | [Runbook ứng phó sự cố](../security/incident-response.vi.md)                           | `src/modules/auth/jobs/security-events-retention.job.ts`, `src/modules/auth/events/*`                                                                                      | `test/audit.e2e-spec.ts`, kênh disclosure trong `SECURITY.md`                                             | Security/Ops        |
| Rà soát truy cập đặc quyền                  | [Rà soát truy cập](../security/access-review.vi.md)                                    | `users.roles.ts`, `users.policy.ts`, `users.controller.ts` (đổi role + event)                                                                                              | `test/authorization.e2e-spec.ts`, audit `security_events`                                                 | Security/Management |
| Mô hình hóa mối đe dọa                      | [STRIDE](../security/stride-threat-model.vi.md)                                        | `src/modules/auth/controllers/*`, `src/modules/auth/handlers/account-linker.handler.ts`, `api-key-auth.provider.ts`                                                        | `test/auth*.e2e-spec.ts`, `test/api-keys.e2e-spec.ts`, `test/security.e2e-spec.ts`                        | Security/Backend    |
| Bảo vệ dữ liệu cá nhân                      | [Ghi chú PDPD](./pdpd-note.md)                                                         | `src/config/mail.config.ts`, `data-retention.md`, luồng `DELETE /me`                                                                                                       | `test/mail.e2e-spec.ts`, `docs/security/data-retention.md`                                                | Legal/Privacy       |
| Chuỗi cung ứng/license/SBOM                 | Chỉ mục này (phần CI)                                                                  | `package-lock.json`, `.github/dependabot.yml`, `.github/workflows/ci.yml`                                                                                                  | Job `precheck`: dependency review + artifact CycloneDX SBOM                                               | DevEx/Security      |

## Đối chiếu khung

| Khung                          | Tài liệu                                                     | Phạm vi                                                                |
| ------------------------------ | ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| OWASP ASVS 5.0 L2              | [owasp-asvs-l2.md](./owasp-asvs-l2.md)                       | V2, V3, V4, V5, V6, V7, V8, V9, V11, V13, V14                          |
| ISO/IEC 27001:2022 Phụ lục A   | [iso-27001-readiness.md](./iso-27001-readiness.md)           | Các control A.5/A.8 chọn lọc; control tổ chức liệt kê là gap           |
| SOC 2 Trust Services Criteria  | [soc2-readiness.md](./soc2-readiness.md)                     | CC6, CC7, CC8                                                          |
| Nghị định 13/2023/NĐ-CP (PDPD) | [pdpd-note.md](./pdpd-note.md)                               | Danh mục, mục đích, retention, quyền chủ thể, gap chuyển dữ liệu/sự cố |
| STRIDE                         | [stride-threat-model.md](../security/stride-threat-model.md) | Đăng nhập, reset, MFA, API key, OIDC, passkey                          |

## Bằng chứng CI

Mọi job nằm trong [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml).
Chưa có workflow quét secret trong repo; cần xác nhận GitHub native secret
scanning trong settings hoặc bổ sung workflow (đã ghi trong sổ khoảng trống).

| Job         | Bằng chứng tạo ra                                                                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `precheck`  | `npm run typecheck`, `npm run format:check`, `npm run lint`, dependency review với allow-list license, `npm audit` (tham khảo), artifact `sbom-cyclonedx` (giữ 30 ngày) |
| `verify`    | `npm run build`, unit test (hoặc coverage trên Node 24), `npm run migration:run`, `npm run test:e2e`, báo cáo JUnit/Sonar, artifact `quality-reports`                   |
| `codeql`    | Phân tích tĩnh cho `javascript-typescript` và `actions`                                                                                                                 |
| `sonarqube` | Quality gate qua OIDC, dùng coverage/test report đã upload                                                                                                              |
| Quét secret | Chưa có bằng chứng trong repo; cần xác nhận settings GitHub native scanning                                                                                             |

Entry point test local (xem [`README.md`](../../README.md)): `npm test`,
`npm run test:e2e`, `npm run test:cov`, `npm run lint`, `npm run typecheck`,
`npm run format:check`. Lần rà soát cuối Phase 7 ghi nhận 117 file/1125 unit test
và 21 file/138 e2e test đạt sau `npm run migration:run` với PostgreSQL/Redis.

## Sổ khoảng trống

| Khoảng trống                                                                        | Tài liệu/bước liên quan                      | Cần từ               |
| ----------------------------------------------------------------------------------- | -------------------------------------------- | -------------------- |
| Bắt buộc MFA cho admin/staff                                                        | ASVS V2.2.2, access review, STRIDE           | Product + Security   |
| Response đổi email xác nhận địa chỉ không dùng được                                 | ASVS V2.5.2                                  | Product + Compliance |
| Xóa cứng tombstone; purge token/API key/challenge hết hạn; xóa email token đang chờ | Data retention 7.4, PDPD 7.10                | Backend              |
| Quy trình retention/xóa cho backup, log, metric, mail provider                      | Data retention 7.4, ISO A.5.33, SOC 2 CC7    | Ops + Legal          |
| Bằng chứng TLS, WAF/edge rate limit, SMTP production, cấu hình redirect OIDC        | ASVS V9, STRIDE 7.9                          | Ops                  |
| Kênh sự cố, on-call, ngưỡng alert, runbook rotate key                               | Incident response 7.5, ISO A.5.24, SOC 2 CC7 | Ops + Security       |
| Danh mục bên xử lý/chuyển dữ liệu, privacy notice, hồ sơ đồng ý, DPIA, export DSR   | PDPD 7.10                                    | Legal/Privacy        |
| Event audit riêng cho liên kết OIDC và đổi passkey                                  | STRIDE 7.9                                   | Backend              |
| DAST / quét hồi quy threat-model tự động                                            | ASVS V14.1.5, STRIDE 7.9                     | Security + DevEx     |
| Chưa có workflow quét secret (gitleaks hoặc tương đương)                            | ASVS V14.2.2, chỉ mục này                    | DevEx/Security       |

## Rà soát cuối Phase 7

- [x] Mọi bước 7.1-7.11 đã được đánh dấu trong
      [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
- [x] Mỗi tài liệu mới có bản mặc định tiếng Anh và bản `*.vi.md` tiếng Việt.
- [x] Mỗi dòng ma trận kiểm soát có trạng thái, bằng chứng và chủ sở hữu.
- [x] Mục còn lại được ghi trong phần priority gaps và sổ ở trên.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, `npm run format:check` đạt
      trên branch này.
- [x] `npm run test:e2e` dùng DB đã đạt khi chạy local (21 file, 138 test) sau
      `npm run migration:run` với PostgreSQL/Redis; job `verify` của CI chạy cùng
      bộ test với service container.
- [ ] Bằng chứng hạ tầng production (TLS, backup, log, SMTP, on-call) vẫn nằm
      ngoài repo và cần Ops bổ sung trước khi tuyên bố chứng nhận/kiểm toán.

Phase 7 khép lại ở mức code/tài liệu. Các mục còn lại là bằng chứng tổ chức /
production, không phải kiểm soát bị thiếu trong repository.
