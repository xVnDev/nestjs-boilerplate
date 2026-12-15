# Access Review (Administrators and Staff)

> Phase 7.6 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This procedure defines how privileged roles (`admin`, `staff`) are reviewed,
> what evidence is used, and how gaps are remediated. It is a manual process
> until an automated report/recertification endpoint exists.

## Scope

- Roles held on `users.roles`: `admin`, `staff`, `customer` (see `users.roles.ts`).
- Administrator-only actions: `PATCH /users/:id/roles`, `DELETE /users/:id`,
  and all abilities through `UserPolicy.before()` (`users.policy.ts`).
- Staff actions: `GET /users`, `GET /users/:id` (`UserPolicy.viewAll`/`view`).
- Related credentials that grant privileged access: active API keys and their
  scopes, active sessions/refresh tokens, MFA state.
- Review of role changes, MFA changes, API key lifecycle, account
  disable/delete, and sign-in anomalies through `security_events`.

## Cadence and owners

| Review                         | Frequency    | Owner                                | Trigger for an ad-hoc review                                   |
| ------------------------------ | ------------ | ------------------------------------ | -------------------------------------------------------------- |
| Full privileged-account review | Quarterly    | Security owner + Engineering manager | New admin/staff hire, offboarding, org change                  |
| Role-change delta review       | Monthly      | Backend maintainer                   | Any `auth.roles.changed` event                                 |
| API key / credential review    | Monthly      | Backend maintainer                   | `auth.api_key.created`, `auth.api_key.revoked`, suspected leak |
| Incident-driven review         | Per incident | Incident commander                   | SEV-1/SEV-2 in the incident runbook (7.5)                      |

## Evidence to collect

1. **Current role roster** — export `users` with `id`, email, roles,
   `disabled_at`, `deleted_at`, `last_login_at`. Do not export password hashes.
2. **Audit events** — query `security_events` for the review window:
   - `auth.roles.changed` (metadata contains `roles` and `actorId`),
   - `auth.api_key.created`, `auth.api_key.revoked`,
   - `auth.mfa.enrolled`, `auth.mfa.disabled`, `auth.mfa.verification_failed`,
   - `auth.account.disabled`, `auth.account.deleted`,
   - `auth.sign_in.succeeded`, `auth.sign_in.failed`,
   - `auth.sign_out_everywhere`.
     Retention is 90 days (`AUTH_SECURITY_EVENTS_RETENTION_DAYS`), so export
     the review evidence into the ticket before it is purged.
3. **Active credentials** — for each privileged account: active sessions,
   refresh-token families, API keys (name/scope/expiry only, never the hash),
   and MFA enabled/disabled state.
4. **Change context** — link each role change to a ticket/PR where possible;
   confirm the actor was authorized to grant that role.

Evidence is stored in the private review ticket, not in a public issue. Avoid
copying raw emails, tokens, or audit rows into chat. Reference user ids.

## Review checklist

For every `admin`:

- [ ] Business owner and reason for `admin` recorded.
- [ ] MFA enrolled; if not, create a remediation item (enforcement is a gap).
- [ ] Last sign-in within the expected period; stale account disabled or
      removed.
- [ ] All API keys have a named owner, minimal scopes, and an expiry.
- [ ] Role changes in the window match an approved request.
- [ ] No shared/service account holds `admin` without a documented exception.

For every `staff`:

- [ ] Business owner and reason for `staff` recorded.
- [ ] Only needs user listing/read access; downgrade to `customer` otherwise.
- [ ] MFA recommended; sign-in history reviewed.
- [ ] No API key with write/delete-equivalent scope unless justified.

For role-change events:

- [ ] Actor was an administrator at the time of the change.
- [ ] Target account identity confirmed outside the app.
- [ ] Change matches the ticket; unexpected changes are treated as security
      incidents (7.5).

## Remediation and follow-up

| Finding                             | Action                                                             | Deadline         |
| ----------------------------------- | ------------------------------------------------------------------ | ---------------- |
| Unknown/stale privileged account    | Disable via existing account flow, then investigate                | Same day (SEV-2) |
| Missing MFA on admin/staff          | Enroll MFA; track enforcement policy gap                           | 7 days           |
| Broad/stale API key                 | Revoke via `DELETE /auth/api-keys/:id`, reissue with minimal scope | 7 days           |
| Unexpected `roles.changed`          | Open incident, preserve audit evidence, rotate credentials         | Immediately      |
| Audit evidence nearing 90-day purge | Export into the review ticket                                      | Before purge     |

Record in the review ticket: date, reviewer, reviewer's manager/approver,
window covered, counts per role, findings, owners and due dates, and links to
remediation PRs/tickets. Close the review only after all SEV-2 findings are
resolved or formally accepted by the Security owner.

## Code/evidence references

- Roles: `src/modules/users/users.roles.ts`, `src/modules/users/users.types.ts`
- Policy: `src/modules/users/users.policy.ts`
- Role-change route and event: `src/modules/users/controllers/users.controller.ts`
- Stable event names: `src/modules/auth/events/security-events.ts`
- Audit persistence: `src/modules/auth/entities/security-event.entity.ts`,
  `src/modules/auth/services/security-events.service.ts`
- Retention job: `src/modules/auth/jobs/security-events-retention.job.ts`
- Authorization tests: `test/authorization.e2e-spec.ts`

## Gaps

- No automated privileged-role report or scheduled reminder.
- No role-based MFA enforcement; MFA availability is not a policy.
- No self-service recertification/approval workflow; evidence lives in tickets.
- API key expiry/revocation cleanup has no purge job (see data retention, 7.4).
