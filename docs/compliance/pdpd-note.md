# PDPD Note — Nghị định 13/2023/NĐ-CP

> Phase 7.10 of [`docs/roadmap/auth-hardening.md`](../roadmap/auth-hardening.md).
> This note maps personal data processed by this NestJS backend to the
> Vietnamese Decree on Personal Data Protection (PDPD). It is a technical
> readiness note, **not legal advice**. Legal/Privacy must confirm lawful bases,
> DPIA triggers, cross-border transfers, and statutory deadlines.

## Scope and roles

- **Controller**: the service operator (organization running the API). Not
  determined by this repository.
- **Processor**: infrastructure and providers that handle data on the
  operator's behalf (PostgreSQL, Redis, mail provider, OIDC provider, log
  platform). Contracts and roles are outside repo and must be inventoried.
- **Data subjects**: registered users and people whose data appears in security
  logs (IP, user-agent) or mail delivery metadata.

The app itself stores no government ID, health, biometric, financial-account,
precise-location, or minor-specific data. Passkeys use WebAuthn public-key
credentials; private keys stay on the client device. Roles and locale are not
personal data by themselves but are linked to an identifiable account.

## Personal data inventory

| Data                                                            | Where                                                                           | Purpose                                          | Proposed lawful basis                                             | Retention / deletion                                             | Notes                                                             |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------- |
| Email address                                                   | `users.email`                                                                   | Account identity, verification, security notices | Performance of the service contract; consent for optional notices | Until deletion/anonymization; then `deleted-<id>@invalid`        | Verify consent for any marketing (none implemented)               |
| User id, roles, locale, status flags                            | `users`                                                                         | Access control, localization, account lifecycle  | Contract / legitimate security interest                           | Until deletion; tombstone retained until purge window is decided | `roles` changes are audited                                       |
| Password hash                                                   | `users.password_hash`                                                           | Authentication                                   | Contract / security obligation                                    | Cleared on `DELETE /me`                                          | scrypt; never plaintext; treat as sensitive for security purposes |
| External identity (provider + subject id)                       | `user_identities`                                                               | OIDC/passkey-style account linking               | Consent at linking time                                           | Deleted on `DELETE /me`                                          | Only provider-verified email is trusted for first-time link       |
| TOTP secret, recovery-code hashes                               | `mfa_*` tables                                                                  | MFA                                              | Consent at enrollment                                             | Deleted on MFA disable or account deletion                       | Encrypted secret / hashed codes                                   |
| Session and refresh tokens, families                            | `sessions`, `refresh_tokens`                                                    | Keep users signed in                             | Contract                                                          | 7d absolute / 1d idle session; 30d refresh, 90d family           | Revoked on sign-out/deletion/reuse detection                      |
| API key hash, name, scopes, expiry, `last_used_at`              | `api_keys`                                                                      | Programmatic access                              | Contract                                                          | 90d default expiry; revoked rows kept until purge job (gap)      | Secret returned once, never stored                                |
| Email tokens, magic links, OIDC/passkey challenges              | `email_tokens`, `magic_links*`, `oidc_logins`, `passkey_challenges`, `handoffs` | One-time flows                                   | Contract                                                          | Minutes to 24h TTL, opportunistic cleanup                        | Pending email tokens not deleted on account deletion (gap)        |
| Security events (user id, ip, user-agent, event type, metadata) | `security_events`                                                               | Fraud/abuse detection, incident evidence         | Legitimate security interest / legal obligation                   | 90 days, daily purge job                                         | Redacted metadata; no passwords/tokens                            |
| Login-failure and notification-dedupe counters                  | Redis keys                                                                      | Abuse protection, notice dedupe                  | Legitimate security interest                                      | 15 min / 1h / 24h TTL                                            | Keys contain normalized email/IP or user id + fingerprint hash    |
| Application logs                                                | stdout / log platform                                                           | Operations, debugging, incident response         | Legitimate interest                                               | Platform-defined (**not set in repo**)                           | Pino redacts credential-like fields                               |
| Mail content and delivery metadata                              | Mail provider                                                                   | Verification, reset, security notices            | Contract                                                          | Provider-defined                                                 | App stores no copy outside dev `.eml` files                       |

## Data subject rights and how to exercise them

PDPD grants rights including being informed, consenting/withdrawing consent,
accessing, correcting, deleting, restricting, objecting to processing, data
portability, complaining, and claiming damages. This app supports them as
follows:

| Right                   | Current support                                                                | Gap / action                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| Be informed / consent   | Notice is expected from the operator's privacy notice outside repo             | Add link from the app/site to the privacy notice; record consent where optional processing exists |
| Access / rectification  | Users can read and update their own account fields via `/me`/users routes      | No self-service export of audit/related records; handle via support ticket                        |
| Deletion                | `DELETE /me` anonymizes the account and revokes all access                     | Tombstone hard-delete and pending-token cleanup pending (7.4)                                     |
| Restriction / objection | Account can be disabled; no self-service restriction toggle                    | Define operator procedure and legal review                                                        |
| Portability             | No export endpoint                                                             | Provide export via support until implemented                                                      |
| Withdraw consent        | MFA can be disabled, passkeys/API keys removed; no marketing processing exists | Document where withdrawal applies in the privacy notice                                           |

Requests arrive through the support/disclosure channel in
[`SECURITY.md`](../../SECURITY.md) or the operator's privacy channel. Verify
identity out of band before acting; do not use API responses to confirm account
existence. Record ticket id, operator, timestamp, affected user id and systems
checked (see [`docs/security/data-retention.md`](../security/data-retention.md)).

## Consent and purpose limitation

- Creating an account and submitting personal data is treated as necessary to
  provide the service; optional processing (if introduced later) needs separate
  consent.
- Email verification proves address ownership; it is **not** marketing consent.
- Security events and abuse counters are used only for security, fraud
  prevention, and incident evidence. Do not repurpose them for analytics
  without a new basis and notice.
- There is no advertising, profiling, or automated decision-making in this
  backend today. If added, perform a DPIA and update this note.

## Retention, transfer, and breach handling

- Retention follows the inventory above and
  [`docs/security/data-retention.md`](../security/data-retention.md); TTLs are defaults
  and may be overridden by environment configuration.
- Backups, log platform, metrics/traces, and mail-provider retention are
  **outside repo** and must be documented by Ops/Legal.
- Cross-border transfers may occur through hosted database/log/mail/OIDC
  providers. Maintain a transfer register and appropriate contracts outside
  this repo.
- For a confirmed personal-data breach, follow
  [`docs/security/incident-response.md`](../security/incident-response.md). Target: notify
  the competent authority within 72 hours of confirmation and affected
  individuals without undue delay, subject to Legal confirmation of the exact
  statutory requirement.

## Gaps to close

1. Privacy notice/consent records and DSR intake owned by Legal/Privacy.
2. Hard-delete/purge window for tombstones, expired tokens, API keys, and
   challenge rows; delete pending email tokens on account deletion.
3. Data-subject export and restriction/objection workflow.
4. Processor/transfer register and contracts for DB, Redis, mail, OIDC, and log
   providers.
5. DPIA decision record and confirmation of lawful bases and breach deadlines.
6. Evidence from production infrastructure attached in the evidence index
   (7.11).
