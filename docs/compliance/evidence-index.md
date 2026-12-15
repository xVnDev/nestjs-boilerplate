# Evidence Index

> Phase 7.11 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This index links each compliance control family to the repository file, test,
> CI job, or runbook that evidences it. It also records the final Phase 7 review
> and the gaps that still require organizational or production evidence.
>
> Convention: English files are the default; `*.vi.md` files are Vietnamese
> translations of the same document.

## Control-family index

| Control family                           | Primary document                                                             | Code / config evidence                                                                                                                                                     | Test / CI evidence                                                                                        | Owner               |
| ---------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------- |
| Authentication (ASVS V2)                 | [OWASP ASVS L2 matrix](./owasp-asvs-l2.md)                                   | `src/config/password-policy.config.ts`, `src/modules/auth/services/password-policy.service.ts`, `breach-check.service.ts`, `login-attempts.service.ts`, `mfa-flow.spec.ts` | `test/security.e2e-spec.ts`, `test/auth-mfa.e2e-spec.ts`, `test/auth.e2e-spec.ts`                         | Backend             |
| Session management (ASVS V3)             | [OWASP ASVS L2 matrix](./owasp-asvs-l2.md)                                   | `src/config/auth.config.ts`, `auth-stack.module.ts`, `auth.controller.ts`                                                                                                  | `test/auth-sessions.e2e-spec.ts`, `test/auth-tokens.e2e-spec.ts`                                          | Backend             |
| Access control (ASVS V4)                 | [OWASP ASVS L2 matrix](./owasp-asvs-l2.md)                                   | `src/modules/auth/auth-stack.module.ts` (auth guard setup), `src/modules/users/users.policy.ts`, `users.roles.ts`                                                          | `test/authorization.e2e-spec.ts`, `test/api-keys.e2e-spec.ts`                                             | Backend             |
| Validation and encoding (ASVS V5)        | [OWASP ASVS L2 matrix](./owasp-asvs-l2.md)                                   | `src/common/pipes/localized-zod-validation.pipe.ts`, strict DTOs under `src/modules/**/dto/`                                                                               | `test/validation.e2e-spec.ts`, `test/security.e2e-spec.ts`                                                | Backend             |
| Cryptography (ASVS V6)                   | [OWASP ASVS L2 matrix](./owasp-asvs-l2.md)                                   | `src/config/logger.config.ts`, `api-keys.repository.ts`, `auth.config.ts`, `credentials.service.ts`                                                                        | `test/audit.e2e-spec.ts`, `test/api-keys.e2e-spec.ts`                                                     | Backend/Security    |
| Logging and errors (ASVS V7)             | [OWASP ASVS L2 matrix](./owasp-asvs-l2.md)                                   | `src/common/filters/i18n-exception.filter.ts`, `request-id.middleware.ts`, `src/modules/auth/events/*`, `listeners/auth-security.listener.ts`                              | `test/audit.e2e-spec.ts`, `test/request-id.e2e-spec.ts`                                                   | Backend             |
| Data protection (ASVS V8)                | [Data retention](../security/data-retention.md), [PDPD note](./pdpd-note.md) | `src/modules/users/controllers/me.controller.ts`, `users.repository.ts`, `security-events-retention.job.ts`                                                                | `test/migrations.e2e-spec.ts`, `test/audit.e2e-spec.ts`                                                   | Backend/Legal       |
| Transport/API config (ASVS V9, V13, V14) | [OWASP ASVS L2 matrix](./owasp-asvs-l2.md)                                   | `src/config/{app,cors,csrf,security,typeorm}.config.ts`, `src/common/setup/*`, `env.validation.ts`, `.env.example`                                                         | `test/security.e2e-spec.ts`, `test/cors.e2e-spec.ts`, `test/csrf.e2e-spec.ts`, `test/openapi.e2e-spec.ts` | Backend/DevEx       |
| ISO 27001 Annex A                        | [ISO 27001 readiness](./iso-27001-readiness.md)                              | `SECURITY.md`, `CONTRIBUTING.md`, `src/config/*`, `src/modules/auth/*`                                                                                                     | CI jobs below, unit/e2e suites, audit trail                                                               | Security/Management |
| SOC 2 TSC CC6/CC7/CC8                    | [SOC 2 readiness](./soc2-readiness.md)                                       | `auth-stack.module.ts`, `users.policy.ts`, `src/main.ts` (Observe), `request-id.middleware.ts`                                                                             | `test/authorization.e2e-spec.ts`, `test/audit.e2e-spec.ts`, `.github/workflows/ci.yml`                    | Security/Ops        |
| Incident response                        | [Incident response runbook](../security/incident-response.md)                | `src/modules/auth/jobs/security-events-retention.job.ts`, `src/modules/auth/events/*`                                                                                      | `test/audit.e2e-spec.ts`, `SECURITY.md` disclosure channel                                                | Security/Ops        |
| Privileged access review                 | [Access review](../security/access-review.md)                                | `users.roles.ts`, `users.policy.ts`, `users.controller.ts` (role change + event)                                                                                           | `test/authorization.e2e-spec.ts`, `security_events` audit                                                 | Security/Management |
| Threat modeling                          | [STRIDE threat model](../security/stride-threat-model.md)                    | `src/modules/auth/controllers/*`, `src/modules/auth/handlers/account-linker.handler.ts`, `api-key-auth.provider.ts`                                                        | `test/auth*.e2e-spec.ts`, `test/api-keys.e2e-spec.ts`, `test/security.e2e-spec.ts`                        | Security/Backend    |
| Personal data protection                 | [PDPD note](./pdpd-note.md)                                                  | `src/config/mail.config.ts`, `data-retention.md`, `DELETE /me` flow                                                                                                        | `test/mail.e2e-spec.ts`, `docs/security/data-retention.md`                                                | Legal/Privacy       |
| Supply chain / licenses / SBOM           | This index below                                                             | `package-lock.json`, `.github/dependabot.yml`, `.github/workflows/ci.yml`                                                                                                  | `precheck` job: dependency review + CycloneDX SBOM artifact                                               | DevEx/Security      |

## Framework crosswalk

| Framework                      | Document                                                     | Scope                                                                      |
| ------------------------------ | ------------------------------------------------------------ | -------------------------------------------------------------------------- |
| OWASP ASVS 5.0 L2              | [owasp-asvs-l2.md](./owasp-asvs-l2.md)                       | V2, V3, V4, V5, V6, V7, V8, V9, V11, V13, V14                              |
| ISO/IEC 27001:2022 Annex A     | [iso-27001-readiness.md](./iso-27001-readiness.md)           | Selected A.5 and A.8 controls; organizational controls listed as gaps      |
| SOC 2 Trust Services Criteria  | [soc2-readiness.md](./soc2-readiness.md)                     | CC6, CC7, CC8                                                              |
| Nghị định 13/2023/NĐ-CP (PDPD) | [pdpd-note.md](./pdpd-note.md)                               | Personal data inventory, purposes, retention, rights, transfer/breach gaps |
| STRIDE                         | [stride-threat-model.md](../security/stride-threat-model.md) | Sign-in, reset, MFA, API key, OIDC, passkey                                |

## CI evidence

All jobs live in [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml).
No repository secret-scan workflow is committed; confirm GitHub native secret
scanning in repository settings or add one (tracked as a gap below).

| Job             | Evidence produced                                                                                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `precheck`      | `npm run typecheck`, `npm run format:check`, `npm run lint`, dependency review with license allow-list, `npm audit` (advisory), `sbom-cyclonedx` artifact (30-day retention) |
| `verify`        | `npm run build`, unit tests (or coverage on Node 24), `npm run migration:run`, `npm run test:e2e`, JUnit/Sonar reports, `quality-reports` artifact                           |
| `codeql`        | Static analysis for `javascript-typescript` and `actions`                                                                                                                    |
| `sonarqube`     | OIDC quality gate using the uploaded coverage/test reports                                                                                                                   |
| Secret scanning | Not evidenced in repo; GitHub native scanning settings must be confirmed                                                                                                     |

Local test entry points (see [`README.md`](../../README.md)): `npm test`,
`npm run test:e2e`, `npm run test:cov`, `npm run lint`, `npm run typecheck`,
`npm run format:check`. The final Phase 7 local run reported 117 unit test files
(1125 tests) and 21 e2e files (138 tests) after `npm run migration:run` with
PostgreSQL/Redis available.

## Open gaps register

| Gap                                                                                           | Linked document / step                       | Needed from          |
| --------------------------------------------------------------------------------------------- | -------------------------------------------- | -------------------- |
| Mandatory MFA for admin/staff                                                                 | ASVS V2.2.2, access review, STRIDE           | Product + Security   |
| Email-change response confirms address is unusable                                            | ASVS V2.5.2                                  | Product + Compliance |
| Hard-delete tombstones; purge expired tokens/API keys/challenges; delete pending email tokens | Data retention 7.4, PDPD 7.10                | Backend              |
| Backup, log, metric, mail-provider retention and deletion process                             | Data retention 7.4, ISO A.5.33, SOC 2 CC7    | Ops + Legal          |
| TLS termination, WAF/edge rate limits, production SMTP and OIDC redirect configuration        | ASVS V9, STRIDE 7.9                          | Ops                  |
| Incident channel, on-call, alert thresholds, key rotation runbook                             | Incident response 7.5, ISO A.5.24, SOC 2 CC7 | Ops + Security       |
| Processor/transfer register, privacy notice, consent records, DPIA, DSR export                | PDPD 7.10                                    | Legal/Privacy        |
| Dedicated audit events for OIDC linking and passkey changes                                   | STRIDE 7.9                                   | Backend              |
| DAST / automated threat-model regression                                                      | ASVS V14.1.5, STRIDE 7.9                     | Security + DevEx     |
| No committed secret-scan workflow (gitleaks or equivalent)                                    | ASVS V14.2.2, this index                     | DevEx/Security       |

## Final Phase 7 review

- [x] Every roadmap step 7.1-7.11 is checked in
      [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
- [x] Each new document has an English default and a Vietnamese `*.vi.md`
      version.
- [x] Each control matrix row records status, evidence, and owner.
- [x] Unresolved items are recorded in priority-gap sections and in the register
      above.
- [x] `npm run lint`, `npm run typecheck`, `npm test`, and
      `npm run format:check` pass locally on this branch.
- [x] Database-backed `npm run test:e2e` passed locally (21 files, 138 tests)
      after `npm run migration:run` with PostgreSQL/Redis; the CI `verify` job
      runs the same suite with service containers.
- [ ] Production infrastructure evidence (TLS, backups, logs, SMTP, on-call)
      is still outside the repository and must be attached by Ops before
      making certification or audit claims.

This closes Phase 7 for code and documentation. The remaining items are
organizational/production evidence, not missing repository controls.
