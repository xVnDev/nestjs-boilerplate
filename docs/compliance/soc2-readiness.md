# SOC 2 Readiness Mapping (Trust Services Criteria)

> Phase 7.3 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This is a **readiness mapping**, not an auditor attestation. It maps selected
> SOC 2 Trust Services Criteria (focus: CC6 Logical/Physical Access, CC7 System
> Operations, CC8 Change Management) to controls in this repository/CI.
> Organization-wide controls (HR, vendor management, physical security, incident
> communications, production monitoring/on-call) are listed as gaps when not
> evidenced in repo.

## Status values

- `Met`: implemented in repo/CI with evidence.
- `Partial`: implemented but missing process/evidence outside code.
- `Organizational`: requires process outside this repository.
- `Planned`: not implemented.

## CC6 — Logical and Physical Access Controls

| TSC   | Control (summary)                                           | Status  | Evidence                                                                                                                                                                                                                                                               | Owner            |
| ----- | ----------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| CC6.1 | Logical access security over protected assets               | Met     | Default-deny auth guard, role/policy authorization, scoped API keys, session/JWT/API key auth (`src/modules/auth/auth-stack.module.ts`, `src/modules/users/users.policy.ts`, `src/modules/auth/providers/api-key-auth.provider.ts`, `test/authorization.e2e-spec.ts`). | Backend          |
| CC6.2 | User registration and authorization                         | Met     | Sign-up/sign-in flows, account identity linking, role assignment endpoints guarded by policy (`src/modules/auth/controllers/auth.controller.ts`, `src/modules/users/controllers/users.controller.ts`, tests).                                                          | Backend          |
| CC6.3 | Role-based access and least privilege                       | Partial | Admin/staff/customer roles and per-route checks exist; no periodic access review or admin MFA enforcement (`users.roles.ts`, `test/authorization.e2e-spec.ts`; gap in 7.6).                                                                                            | Backend/Security |
| CC6.6 | Protection against external threats                         | Met     | Password policy/breach checks, login throttling/lockout, CSRF, security headers, strict DTOs, request size limits (`test/security.e2e-spec.ts`, `test/csrf.e2e-spec.ts`, `password-policy.service.ts`, `login-attempts.service.ts`).                                   | Backend          |
| CC6.7 | Transmission/data protection controls                       | Partial | HTTPS/cookie/TLS-capable config and hashed/encrypted secrets in app; production TLS/SMTP/WAF evidence is outside repo (`auth.config.ts`, `typeorm.config.ts`, `docs/security/email-deliverability.md`).                                                                | Ops              |
| CC6.8 | Controls against malicious/unauthorized software/components | Met     | Dependency review, Dependabot, CodeQL, SonarQube, lockfile/CI checks (`.github/workflows/ci.yml`, `.github/dependabot.yml`, `package-lock.json`).                                                                                                                      | DevEx/Security   |

## CC7 — System Operations

| TSC   | Control (summary)                                                | Status  | Evidence                                                                                                                                                                                                            | Owner        |
| ----- | ---------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| CC7.1 | Detect and monitor security-relevant configuration/asset changes | Partial | CI, CodeQL, dependency review, migration tests, audit events exist; production infrastructure monitoring/alerting is outside repo (`.github/workflows/ci.yml`, `test/migrations.e2e-spec.ts`, `security-events.*`). | DevEx/Ops    |
| CC7.2 | Monitor system components for anomalies/security events          | Partial | Security event audit log, request IDs, Observe integration hooks (`request-id.middleware.ts`, `auth-security.listener.ts`, `observe` config); alert thresholds/runbooks not documented.                             | Backend/Ops  |
| CC7.3 | Evaluate security events and incidents                           | Planned | No incident classification/triage/SLA runbook yet (Phase 7.5).                                                                                                                                                      | Security/Ops |
| CC7.4 | Respond to identified security incidents                         | Planned | No incident response playbook/communication/escalation record (Phase 7.5).                                                                                                                                          | Security/Ops |
| CC7.5 | Recover from incidents and restore service                       | Planned | No recovery/runbook/revocation procedure documented (Phase 7.5).                                                                                                                                                    | Security/Ops |

## CC8 — Change Management

| TSC   | Control (summary)                                      | Status          | Evidence                                                                                                                                                                                                                                | Owner            |
| ----- | ------------------------------------------------------ | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- |
| CC8.1 | Changes are authorized, designed, tested, and approved | Met (technical) | PR/CI workflow, required checks pattern, typed config, migration workflow, unit/e2e/CodeQL/Sonar gates (`.github/workflows/ci.yml`, `CONTRIBUTING.md`, `test/*`, `src/typeorm/migrations/*`). Formal approval policy is organizational. | DevEx/Management |

## Supporting evidence

- Auth/session/MFA/API key tests: `test/auth*.e2e-spec.ts`, `test/security.e2e-spec.ts`, `test/authorization.e2e-spec.ts`.
- Audit trail: `src/modules/auth/entities/security-event.entity.ts`, `services/security-events.service.ts`, `listeners/auth-security.listener.ts`, `test/audit.e2e-spec.ts`.
- Change/quality gates: `.github/workflows/ci.yml`, `vitest.config*.ts`, `package.json` scripts.
- Data handling draft: `docs/security/data-retention.md`.

## Priority gaps

- Incident response runbook and SLAs (7.5).
- Access review process and evidence (7.6).
- Infrastructure evidence (TLS, monitoring/alerts, backups, SMTP) (7.4/7.11).
- Evidence index linking controls to artifacts (7.11).
