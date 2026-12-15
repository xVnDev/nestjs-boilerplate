# Security Policy

## Scope

This policy covers the NestJS backend in this repository: its HTTP API,
authentication/session/MFA/API-key flows, configuration and CI supply-chain
controls. Report issues in code, dependencies, workflows, or documentation that
affect those components.

Out of scope for this repository's maintainers:

- Deployment infrastructure, WAF/CDN, TLS termination, PostgreSQL/Redis hosts,
  mail providers and on-call operations (contact the operator instead).
- Third-party services and their independent vulnerabilities.
- Social engineering, physical security, and issues requiring access to other
  users' accounts or production data.

If you are unsure whether something is in scope, send the report privately and
we will route it.

## Supported Versions

Security fixes are applied to the latest code on the default branch and the
latest published release. Older releases and forks are not supported.

| Version        | Supported |
| -------------- | --------- |
| Latest (v2.x)  | Yes       |
| Older releases | No        |

When reporting, include the version/commit SHA you tested if available.

## Reporting a Vulnerability

Please do not report security vulnerabilities through public GitHub issues,
discussions, or pull requests.

Report them privately by emailing [hi@vndev.top](mailto:hi@vndev.top) with:

- A description of the vulnerability and the affected endpoint/component.
- Steps to reproduce or a minimal proof of concept.
- The potential impact (for example: account takeover, data exposure, bypass).
- Any suggested fix, if available.
- The version/commit SHA and environment (development/staging/production).

Please do not include real credentials, tokens, or personal data in the report.
Stop testing once impact is demonstrated, and do not access or modify other
users' data. We will not pursue legal action against good-faith research that
follows this policy.

## Response Targets

These are targets for reports received through the private channel, not
guarantees. Timing depends on severity and complexity.

| Stage                              | Target                                        |
| ---------------------------------- | --------------------------------------------- |
| Acknowledge receipt                | Within 3 business days                        |
| Confirm/reject and assign severity | Within 5 business days                        |
| Initial mitigation or workaround   | SEV-1: 1 business day; SEV-2: 5 business days |
| Fix and release                    | SEV-1: 7 days; SEV-2: 30 days; SEV-3: 90 days |
| Status update while open           | At least every 7 days                         |

Internal severe incidents follow the [incident response runbook](./docs/security/incident-response.md).
Confirmed account/data compromise is communicated to affected users as
described there. Public disclosure is coordinated after a fix or mitigation is
available; please give us a reasonable window before publishing.

## Automated Checks

Every pull request to `dev` or `master`, and every push to either branch, runs
the scans in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml):

- **CodeQL** analyzes the TypeScript sources and the workflow files.
- **Dependency review** blocks high-severity vulnerabilities in runtime and
  development dependencies, enforces a permissive-license allow-list, and
  checks the OpenSSF Scorecard of new dependencies.
- **CycloneDX SBOM** is generated from `package-lock.json` and uploaded as a
  CI artifact for supply-chain review.
- **SonarQube Cloud** analyzes the code, reuses the CI coverage and test
  reports, and enforces the quality gate.
- **Dependabot** keeps npm packages and pinned GitHub Actions up to date.

`npm audit` also runs on every pipeline, as an advisory check that does not
block a pull request on its own.

## Related Documents

- [Incident response runbook](./docs/security/incident-response.md)
- [Data retention and deletion](./docs/security/data-retention.md)
- [Privileged access review](./docs/security/access-review.md)
- [OWASP ASVS L2 matrix](./docs/compliance/owasp-asvs-l2.md)
- [Evidence index](./docs/compliance/evidence-index.md)
