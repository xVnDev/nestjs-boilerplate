# Security & Compliance Traceability

**Project:** nestjs-ddd
**Source of truth:** [`roadmap.md`](../../roadmap.md) §11 — Security & Compliance Traceability
**Targets:** ISO/IEC 27001:2022 Annex A · OWASP ASVS 4.0 Level 2 · HIPAA Security Rule §164.312 · GDPR Art. 32

This document reconciles every shipped security control with the standards it
satisfies and the code that implements it. Every row from roadmap §11 is
reproduced below without renaming or dropping a control. Evidence is filled in
by the follow-up compliance atomics; a cell marked `TBD` means the control is
not yet reconciled and the document must not be treated as complete.

## Control mapping

| Control | ISO 27001:2022 | OWASP ASVS 4.0 L2 | HIPAA §164.312 | GDPR | Code location | Evidence |
| :------ | :------------- | :---------------- | :------------- | :--- | :------------ | :------- |
| Argon2id hashing + dummy-hash timing defence | A.5.15, A.8.24 | V2.1 | (d) Access Control | Art. 32(1)(a) | `src/modules/user/adapters/`, `src/modules/security/` | ISO evidence: `src/modules/user/infrastructure/adapters/argon2-password-hasher.adapter.ts` (Argon2id KDF), `src/modules/shared/ports/conformance/password-hasher.conformance-spec.ts` (shared adapter conformance), and `src/modules/security/credential-verifier.timing.spec.ts` (dummy-hash timing defence).<br>ASVS L2 evidence: `src/modules/shared/ports/conformance/password-hasher.conformance-spec.ts` proves V2.1 password hashing across adapters; `src/modules/security/credential-verifier.timing.spec.ts` proves the timing-safe path. |
| Native security headers | A.8.20 | V14.4 | (e) Transmission | Art. 32(1)(a) | `src/main.ts` | ISO evidence: `src/main.ts` calls `app.useSecurityHeaders(...)` during bootstrap; `test/security-headers.e2e-spec.ts` proves the headers are present on live responses.<br>ASVS L2 evidence: `test/security-headers.e2e-spec.ts` asserts V14.4 headers on the live HTTP surface. |
| Validation, whitelist, exception filter | A.8.29 | V5.1 | (c) Integrity | Art. 32(1)(b) | `src/common/`, `src/main.ts` | ISO evidence: `src/main.ts` installs the global `ValidationPipe` (whitelist + transform); `src/common/filters/domain-exception.filter.ts` maps domain failures safely. Covered by `test/validation.e2e-spec.ts` and `test/domain-error-filter.e2e-spec.ts`.<br>ASVS L2 evidence: `test/validation.e2e-spec.ts` proves V5.1 allow-list validation and rejection of unexpected input. |
| Field-level AES-256-GCM encryption | A.8.24 | V8.3 | (a)(2)(iv) | Art. 32(1)(a) | `src/common/crypto/` | ISO evidence: `src/common/crypto/aes-gcm-encryption.service.ts` implements AES-256-GCM with versioned key material; `src/common/crypto/encrypted-column.transformer.ts` applies it to entities. Covered by `src/common/crypto/aes-gcm-encryption.service.spec.ts` and `test/field-encryption.integration-spec.ts`.<br>ASVS L2 evidence: `src/common/crypto/encryption-service.conformance.spec.ts` proves V8.3 authenticated encryption and key-version handling. |
| RS256 + `kid` rotation, blacklist, revocation | A.5.17, A.8.24 | V3.5, V3.3 | (d) Session integrity | Art. 32(1)(b) | `src/modules/auth/` | ISO evidence: `src/modules/auth/adapters/key-registry.adapter.ts` publishes RS256 keys with `kid`; `src/modules/auth/adapters/keyv-token-blacklist.adapter.ts` blocks revoked tokens; `src/modules/auth/use-cases/revoke-tokens.use-case.ts` implements scoped revocation. Covered by their specs, `src/modules/auth/adapters/jwt-token-issuer.adapter.spec.ts`, `src/modules/auth/use-cases/rotate-refresh-token.use-case.spec.ts`, and `test/auth-refresh.e2e-spec.ts`.<br>ASVS L2 evidence: `src/modules/auth/adapters/jwt-token-issuer.adapter.spec.ts` proves V3.5 signed token issuance; `src/modules/auth/use-cases/rotate-refresh-token.use-case.spec.ts` proves V3.3 refresh rotation and reuse detection. |
| MFA, OTP, magic link, recovery codes | A.5.17 | V2.8 | (d) | Art. 32(1)(b) | `src/modules/security/` | ISO evidence: `src/modules/security/application/use-cases/enroll-totp.use-case.ts` and `src/modules/security/application/use-cases/mfa-challenge.service.ts` enforce MFA; `src/modules/security/adapters/totp.otplib.adapter.ts`, `src/modules/security/adapters/recovery-code.memory.adapter.ts`, and `src/modules/security/adapters/magic-link-token.redis.adapter.ts` implement the factors. Covered by `test/totp-enrollment.e2e-spec.ts`, `test/recovery-code.e2e-spec.ts`, and `test/magic-link.e2e-spec.ts`.<br>ASVS L2 evidence: `test/totp-enrollment.e2e-spec.ts` and `test/recovery-code.e2e-spec.ts` prove V2.8 multi-factor and recovery-code flows. |
| Idempotency, throttling, circuit breaker | A.8.23 | V11.1 | (c) System integrity | Art. 32(1)(b) | `src/common/middleware/` | ISO evidence: `src/common/middleware/idempotency.middleware.ts` prevents replayed writes; `src/common/middleware/rate-limit.guard.ts` throttles abusive clients; `src/modules/shared/infrastructure/resilience/in-process-circuit-breaker.adapter.ts` isolates failing dependencies. Covered by `test/idempotency.e2e-spec.ts`, `test/rate-limit.e2e-spec.ts`, and `test/circuit-breaker.e2e-spec.ts`.<br>ASVS L2 evidence: `test/idempotency.e2e-spec.ts` proves V11.1 replay protection; `src/modules/shared/infrastructure/resilience/circuit-breaker.conformance.spec.ts` proves breaker behaviour across adapters. |
| Audit logging + secrets rotation | A.8.15, A.5.17 | V7.2 | (b) Audit controls | Art. 32(1)(d) | `src/modules/security/` | ISO evidence: `src/modules/security/application/audit.emitter.ts` emits redacted security events; `src/modules/security/adapters/audit-log.typeorm.adapter.ts` persists them; `src/modules/security/application/secret-rotation.service.ts` and `scripts/rotate-secret.mjs` rotate versioned secrets. Covered by `test/audit.e2e-spec.ts` and `test/secrets-rotation.e2e-spec.ts`.<br>ASVS L2 evidence: `test/audit.e2e-spec.ts` proves V7.2 security-event logging with redaction. |
| Dependency & SAST pipelines | A.8.8, A.8.29 | V14.2 | (b) | Art. 32(1)(d) | `.github/workflows/` | ISO evidence: `.github/workflows/ci.yml` runs the quality, dependency and CodeQL SAST gates; `.github/dependabot.yml` keeps dependencies patched and reviewed before merge.<br>ASVS L2 evidence: `.github/workflows/ci.yml` runs the CodeQL V14.2 SAST gate; `test/architecture/architecture-guard.selftest.spec.ts` proves the architecture guard catches violations. |

> **OWASP ASVS target level:** Level 2 (L2). Any deviation from an L2
> requirement is recorded in [Residual gaps & waivers](#residual-gaps--waivers)
> instead of being claimed as fully satisfied.

## Residual gaps & waivers

Residual gaps are recorded by `P09-09e` once every standard column above has
been reconciled.
