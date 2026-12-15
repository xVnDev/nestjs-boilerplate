# Incident Response Runbook

> Phase 7.5 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This runbook defines how to classify, report, triage, contain, and recover
> from security incidents affecting this service. It is an application-level
> runbook; infrastructure/on-call ownership must be assigned by Operations.

## Scope

Covers incidents involving:

- Authentication/session compromise (account takeover, stolen refresh token,
  leaked API key, MFA bypass).
- Credential exposure (password leaks, secret in logs, leaked JWT/TOTP keys).
- Abuse (brute force, credential stuffing, mass sign-up/reset abuse).
- Data exposure or integrity issues (user PII, audit logs, unauthorized role
  change, deletion failures).
- Availability/security regressions in auth-critical endpoints.

## Severity levels

| Severity       | Examples                                                                                 | Initial response                                       | Update cadence  |
| -------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------- |
| SEV-1 Critical | Active account takeover, leaked production secret, auth bypass, confirmed data breach    | 15 minutes (business hours) / 30 minutes (after hours) | Every 30-60 min |
| SEV-2 High     | Exploitable vulnerability not yet exploited, suspicious admin activity, widespread abuse | 1 hour                                                 | Every 2-4 hours |
| SEV-3 Medium   | Limited abuse, failed attack spike, non-sensitive bug with security impact               | 1 business day                                         | Daily           |
| SEV-4 Low      | Hardening gap, documentation/control gap, low-risk misconfiguration                      | 3 business days                                        | As needed       |

## Reporting channels

- **Private vulnerability report**: `hi@vndev.top` (per `SECURITY.md`).
- **Internal incident channel**: create a private incident ticket/chat (Ops to
  define the canonical channel; do not use public GitHub issues for active
  vulnerabilities).
- **Escalation**: Backend maintainer -> Security owner -> Ops/on-call -> Legal/Privacy
  when personal data is affected.

Do not post secrets, tokens, user emails, or raw audit rows in public issues.

## First response checklist (0-30 minutes)

1. **Acknowledge** report and assign incident commander (IC).
2. **Classify severity** using the table above.
3. **Preserve evidence**: request id, timestamps (UTC), affected endpoint,
   account ids (not passwords/tokens), relevant audit events.
4. **Contain** active abuse before deep diagnosis.
5. **Open incident record** with timeline, owner, status, and next update time.

## Triage and evidence

Collect only what is needed:

- API/request evidence: `x-request-id`, response status, endpoint, UTC time.
- Audit rows: `security_events` for affected user id/type/time window.
- App logs: filter by request id; confirm secrets are redacted.
- Config/version: deployed commit SHA, environment, feature flags/env values
  (never copy secret values).

Useful code/evidence locations:

- Request correlation: `src/common/middleware/request-id.middleware.ts`
- Audit schema/service: `src/modules/auth/entities/security-event.entity.ts`,
  `src/modules/auth/services/security-events.service.ts`
- Security event listeners: `src/modules/auth/listeners/auth-security.listener.ts`,
  `src/modules/auth/listeners/account-notifications.listener.ts`
- Retention job: `src/modules/auth/jobs/security-events-retention.job.ts`

## Containment playbooks

### 1) Compromised account

- Force sign-out everywhere: `POST /auth/sign-out-everywhere` (admin/support
  runbook if user cannot authenticate).
- Revoke API keys for the user; rotate any exposed key.
- Require password reset and MFA re-enrollment if MFA secret may be exposed.
- Review `security_events` for sign-in, password/email/MFA/API-key changes.

### 2) Leaked API key / JWT secret / TOTP encryption key

- **API key**: revoke affected key(s) (`DELETE /auth/api-keys/:id` or repository
  operation for incident response), notify owner, issue replacement.
- **JWT secret (`JWT_SECRET`)**: rotate secret, deploy, invalidate existing
  sessions/tokens as required by auth package behavior; force re-authentication.
- **TOTP encryption keys (`TOTP_ENCRYPTION_KEYS`)**: rotate using configured key
  list process, verify decrypt/enroll flows, require MFA re-enrollment only if
  compromise is confirmed.
- **DB/Redis/mail credentials**: rotate in secret manager, restart services,
  audit access logs at provider.

Never commit rotated secrets. Record key id/name and rotation time, not value.

### 3) Brute force / credential stuffing spike

- Confirm 429/lockout behavior and `Retry-After` headers.
- Tighten `AUTH_LOGIN_MAX_ATTEMPTS`, `AUTH_LOGIN_LOCKOUT_TTL`,
  `THROTTLE_*`, or temporarily block offending IP ranges at edge/WAF.
- Inspect audit events for `auth.sign_in.failed` with lockout reason.
- Do not disable fail-open breach checks unless directed by incident commander.

### 4) Vulnerable dependency or code path

- Create private fix branch/PR.
- Add regression test before release when possible.
- Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`.
- For critical auth issues, deploy hotfix and backport as needed.

### 5) Data deletion / privacy request incident

- Follow [`docs/security/data-retention.md`](./data-retention.md).
- Confirm anonymization and revocation; record ticket and evidence.
- Escalate to Legal/Privacy if request is regulatory or deadline-bound.

## Communication

- Internal updates: severity, impact, containment status, next ETA.
- User notification: required for confirmed account/data compromise; coordinate
  with Legal/Privacy/Product.
- Public disclosure: after fix/mitigation, publish advisory without exploit
  details until users can update.

## Recovery and closure

1. Confirm exploit path is closed and regression test exists.
2. Rotate affected credentials/keys.
3. Verify monitoring/audit signals return to baseline.
4. Document timeline, root cause, customer impact, and corrective actions.
5. Link incident record to PR/commit and evidence index (Phase 7.11).

## Post-incident actions

- Add/adjust detection (alert, audit event, metric, test).
- Review access for affected admin/staff accounts (Phase 7.6).
- Update this runbook and roadmap status when controls change.
