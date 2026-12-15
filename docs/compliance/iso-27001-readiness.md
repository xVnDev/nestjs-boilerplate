# ISO/IEC 27001:2022 Readiness Mapping (Annex A)

> Phase 7.2 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This is a **readiness mapping**, not certification evidence. It maps selected
> Annex A controls (focus: A.5 Organizational, A.8 Technological) to controls
> implemented in this repository/CI. Out-of-repo ISMS processes (risk register,
> management review, vendor contracts, physical security, HR) are marked as
> organizational gaps.

## Status values

- `Met`: technical/process control exists in repo/CI with evidence.
- `Partial`: implemented in part; gap noted.
- `Organizational`: requires ISMS/process outside code.
- `Planned`: not implemented.

## A.5 — Organizational controls (selected)

| Annex A | Control (summary)                                                 | Status         | Evidence                                                                                                                                                                                                                          | Owner               |
| ------- | ----------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- |
| A.5.1   | Policies for information security                                 | Partial        | Security policy and contribution rules exist (`SECURITY.md`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`); no full ISMS policy set/versioned approval record in repo.                                                                 | Security/Management |
| A.5.2   | Information security roles and responsibilities                   | Partial        | CODEOWNERS/review flow implied by GitHub workflow; compliance docs assign owner columns. No formal RACI/ISMS role register in repo.                                                                                               | Management          |
| A.5.8   | Information security in project management                        | Met            | Roadmap-gated delivery, PR/commit conventions, CI gates (`docs/roadmap/auth-hardening.md`, `CONTRIBUTING.md`, `.github/workflows/ci.yml`).                                                                                        | DevEx               |
| A.5.10  | Acceptable use of information and other associated assets         | Organizational | No acceptable-use policy in repo; depends on company policy.                                                                                                                                                                      | HR/Management       |
| A.5.14  | Information transfer                                              | Partial        | Mail/auth flows use configured transports and security notices (`src/config/mail.config.ts`, `docs/security/email-deliverability.md`); production TLS/SMTP evidence is outside repo.                                              | Ops                 |
| A.5.15  | Access control                                                    | Met            | Deny-by-default authz, roles/policies, session/JWT/API key controls (`src/modules/auth/auth-stack.module.ts`, `src/modules/users/users.policy.ts`, `test/authorization.e2e-spec.ts`).                                             | Backend             |
| A.5.16  | Identity management                                               | Met            | User lifecycle, password/MFA/passkey/OIDC/magic-link identities, account deletion/anonymization flow (`src/modules/users/*`, `src/modules/auth/*`, `test/auth*.e2e-spec.ts`).                                                     | Backend             |
| A.5.17  | Authentication information                                        | Met            | Password policy + breach check, MFA, recovery codes, API key hash-only storage (`src/modules/auth/services/password-policy.service.ts`, `breach-check.service.ts`, `api-keys.repository.ts`).                                     | Backend             |
| A.5.23  | Information security for use of cloud services                    | Organizational | No cloud vendor inventory/shared-responsibility record in repo.                                                                                                                                                                   | Ops/Management      |
| A.5.24  | Information security incident management planning and preparation | Planned        | No incident response runbook yet; scheduled in Phase 7.5 (`docs/security/incident-response.md`).                                                                                                                                  | Security/Ops        |
| A.5.25  | Assessment and decision on information security events            | Planned        | Audit events exist, but triage/severity/SLA process not documented (Phase 7.5).                                                                                                                                                   | Security/Ops        |
| A.5.28  | Collection of evidence                                            | Partial        | Audit trail, CI logs/artifacts, OpenAPI snapshot, migration/e2e tests provide technical evidence (`src/modules/auth/services/security-events.*`, `.github/workflows/ci.yml`, `test/*e2e-spec.ts`); evidence index planned (7.11). | Security/DevEx      |
| A.5.33  | Protection of records                                             | Partial        | Security events retained 90 days (`src/modules/auth/jobs/security-events-retention.job.ts`); backup/legal-hold handling outside repo not defined.                                                                                 | Backend/Ops         |

## A.8 — Technological controls (selected)

| Annex A | Control (summary)                              | Status  | Evidence                                                                                                                                                                                                                | Owner            |
| ------- | ---------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| A.8.2   | Privileged access rights                       | Partial | Admin/staff roles and route policies exist (`src/modules/users/users.roles.ts`, `users.policy.ts`); no periodic access review process yet (7.6).                                                                        | Backend/Security |
| A.8.3   | Information access restriction                 | Met     | Default-deny guard, scoped API keys, per-route policy checks (`auth-stack.module.ts`, `api-key-auth.provider.ts`, `test/api-keys.e2e-spec.ts`, `test/authorization.e2e-spec.ts`).                                       | Backend          |
| A.8.5   | Secure authentication                          | Met     | Sessions/tokens, MFA/passkeys/magic link, brute-force controls, password policy (`src/config/auth.config.ts`, `src/modules/auth/*`, `test/security.e2e-spec.ts`).                                                       | Backend          |
| A.8.8   | Management of technical vulnerabilities        | Partial | Dependency review, Dependabot, npm audit advisory, CodeQL, SonarQube (`.github/workflows/ci.yml`, `.github/dependabot.yml`); no SLA/patch policy doc.                                                                   | DevEx/Security   |
| A.8.9   | Configuration management                       | Met     | Typed env validation/config modules, `.env.example`, CI checks (`src/config/*.ts`, `env.validation.ts`, `.env.example`, `.github/workflows/ci.yml`).                                                                    | Backend/DevEx    |
| A.8.10  | Information deletion                           | Partial | Account deletion/anonymization and session/token/key revocation implemented (`me.controller.ts`, `users.repository.ts`); tombstone/token purge and backup deletion gaps documented (`docs/security/data-retention.md`). | Backend          |
| A.8.11  | Data masking                                   | Partial | Secret redaction in logs/audit metadata (`src/config/logger.config.ts`, `security-events.service.ts`); no general PII masking policy for exports/support tooling.                                                       | Backend          |
| A.8.12  | Data leakage prevention                        | Partial | No plaintext API key storage, redaction, strict DTOs, no secret logging; no DLP tooling for endpoints/backups.                                                                                                          | Backend/Security |
| A.8.15  | Logging                                        | Met     | Structured logs, request id, security event audit log (`src/common/middleware/request-id.middleware.ts`, `src/modules/auth/listeners/auth-security.listener.ts`, `security-events.service.ts`).                         | Backend          |
| A.8.16  | Monitoring activities                          | Partial | Observe integration and audit events exist (`src/main.ts`, `@nestjs/observe` config); alerting/SOC monitoring outside repo not defined.                                                                                 | Ops              |
| A.8.24  | Use of cryptography                            | Met     | Password hashing, token/key hashing, encrypted TOTP secrets, TLS-capable config (`credentials.service.ts`, `api-keys.repository.ts`, `auth.config.ts`, `typeorm.config.ts`).                                            | Backend          |
| A.8.25  | Secure development life cycle                  | Met     | Lint/type/test/coverage gates, e2e, migration tests, code review/CI (`.github/workflows/ci.yml`, `vitest` configs, `test/migrations.e2e-spec.ts`).                                                                      | DevEx            |
| A.8.26  | Application security requirements              | Partial | ASVS matrix and roadmap define requirements (`docs/compliance/owasp-asvs-l2.md`, `docs/roadmap/auth-hardening.md`); formal product security requirement process is organizational.                                      | Product/Security |
| A.8.28  | Secure coding                                  | Met     | Strict DTO validation, standardized errors, no raw SQL from user input, CSRF/CORS/security headers/rate limits (`test/security.e2e-spec.ts`, `test/csrf.e2e-spec.ts`, `common/setup/*`).                                | Backend          |
| A.8.29  | Security testing in development and acceptance | Met     | Unit/e2e/security/i18n/openapi/audit suites in CI with real Postgres/Redis (`.github/workflows/ci.yml`, `test/*.e2e-spec.ts`).                                                                                          | QA/DevEx         |
| A.8.32  | Change management                              | Partial | PR/CI workflow and migrations exist; no formal change-approval/emergency-change record outside GitHub.                                                                                                                  | DevEx/Management |

## Gaps to close before claiming readiness

- Add incident response, access review, and evidence index (7.5, 7.6, 7.11).
- Define vulnerability/patch SLA and privileged access review cadence.
- Add infrastructure evidence (TLS, backups, log retention, SMTP) and cloud/vendor responsibilities.
- Complete data-retention deletion gaps (7.4).
