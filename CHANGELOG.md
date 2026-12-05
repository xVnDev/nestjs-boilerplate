# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

## [1.0.0] - 2026-12-05

### Added

- DDD-first NestJS 12 foundation with bounded contexts, port/adapter seams and enforced layer dependencies.
- Typed, Joi-validated configuration, structured redacting logger, native security headers, graceful shutdown and OpenAPI/Scalar documentation.
- Postgres persistence with soft delete and migrations, plus Keyv/Redis cache, BullMQ queue and mail delivery with first-class in-memory fallbacks.
- Local, federated (Google, Microsoft, GitHub, Apple, X), MFA/TOTP, OTP, magic-link, recovery-code and device-token authentication flows.
- Self-service registration, login, password recovery, password change and identity-verified account unlock.
- Sliding-window rate limiting, idempotency, resilience/circuit breaking and field-level AES-256-GCM encryption at rest.
- OpenTelemetry tracing, Prometheus metrics and multi-channel alerting (Telegram, Slack, Discord, email).
- Security compliance traceability for ISO/IEC 27001:2022, OWASP ASVS 4.0 L2, HIPAA §164.312 and GDPR Art. 32, with an automated reconciler.

### Changed

- Promoted the release-candidate foundation to the `1.0.0` release.

### Security

- Argon2id password hashing with dummy-hash timing defence, breach-list policy and layered account lockout.
- RS256 JWT issuance with `kid` rotation, token blacklist and account/user/device/session revocation.
- Global validation whitelist, safe domain-error mapping and secure-by-default HTTP headers.
- Versioned secrets rotation and redacted security audit logging for sensitive events.
