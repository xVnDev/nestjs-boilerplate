# Security Policy

## Supported Versions

Security fixes are applied to the latest code on the default branch.

| Version        | Supported |
| -------------- | --------- |
| Latest (v2.x)  | Yes       |
| Older releases | No        |

## Automated Checks

Every pull request to `dev` or `master`, and every push to either branch, runs the scans in [`.github/workflows/ci.yml`](./.github/workflows/ci.yml):

- **CodeQL** analyzes the TypeScript sources and the workflow files with the `security-and-quality` query suite.
- **Dependency review** blocks high-severity vulnerabilities in runtime and development dependencies, enforces a permissive-license allow-list, and checks the OpenSSF Scorecard of new dependencies.
- **SonarQube Cloud** analyzes the code, reuses the CI coverage and test reports, and enforces the quality gate.
- **Dependabot** keeps npm packages and pinned GitHub Actions up to date.

`npm audit` also runs on every pipeline, as an advisory check that does not block a pull request on its own.

## Reporting a Vulnerability

Please do not report security vulnerabilities through public GitHub issues.

Instead, report them privately by emailing [hi@vndev.top](mailto:hi@vndev.top) with:

- A description of the vulnerability
- Steps to reproduce or a proof of concept
- The potential impact
- Any suggested fix, if available

You can expect an initial response as soon as possible. If the report is confirmed, a fix will be prepared and released before public disclosure when practical.
