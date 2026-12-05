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
| Argon2id hashing + dummy-hash timing defence | A.5.15, A.8.24 | V2.1 | (d) Access Control | Art. 32(1)(a) | `src/modules/user/adapters/`, `src/modules/security/` | TBD |
| Native security headers | A.8.20 | V14.4 | (e) Transmission | Art. 32(1)(a) | `src/main.ts` | TBD |
| Validation, whitelist, exception filter | A.8.29 | V5.1 | (c) Integrity | Art. 32(1)(b) | `src/common/`, `src/main.ts` | TBD |
| Field-level AES-256-GCM encryption | A.8.24 | V8.3 | (a)(2)(iv) | Art. 32(1)(a) | `src/common/crypto/` | TBD |
| RS256 + `kid` rotation, blacklist, revocation | A.5.17, A.8.24 | V3.5, V3.3 | (d) Session integrity | Art. 32(1)(b) | `src/modules/auth/` | TBD |
| MFA, OTP, magic link, recovery codes | A.5.17 | V2.8 | (d) | Art. 32(1)(b) | `src/modules/security/` | TBD |
| Idempotency, throttling, circuit breaker | A.8.23 | V11.1 | (c) System integrity | Art. 32(1)(b) | `src/common/middleware/` | TBD |
| Audit logging + secrets rotation | A.8.15, A.5.17 | V7.2 | (b) Audit controls | Art. 32(1)(d) | `src/modules/security/` | TBD |
| Dependency & SAST pipelines | A.8.8, A.8.29 | V14.2 | (b) | Art. 32(1)(d) | `.github/workflows/` | TBD |

## Residual gaps & waivers

Residual gaps are recorded by `P09-09e` once every standard column above has
been reconciled.
