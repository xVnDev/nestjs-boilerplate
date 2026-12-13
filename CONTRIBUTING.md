# Contributing

Thanks for your interest in contributing to this project.

## Before You Start

- Search existing [issues](https://github.com/xVnDev/nestjs-boilerplate/issues) and pull requests before creating a new one.
- For larger changes, open an issue first to discuss the approach.
- Security issues belong in [SECURITY.md](./SECURITY.md), never in a public issue.

## Development Setup

### Prerequisites

- Node.js `>= 24`
- npm
- Optional: PostgreSQL 16+ for the database and auth stack
- Optional: Redis 7+ for shared caching and queues

### Setup

```bash
git clone https://github.com/xVnDev/nestjs-boilerplate.git
cd nestjs-boilerplate
npm ci
cp .env.example .env
```

The app boots without PostgreSQL or Redis. To exercise authentication locally, set `DATABASE_ENABLED=true`, provide the database settings and a `JWT_SECRET` of at least 32 bytes, then run the migrations:

```bash
npm run migration:run
```

### Useful Commands

```bash
npm run start:dev     # Run in watch mode
npm run format        # Format source, tests, and root config files
npm run format:check  # Check formatting without writing
npm run lint          # Lint
npm run lint:fix      # Lint and auto-fix
npm run typecheck     # Type check
npm run test          # Unit tests
npm run test:cov      # Unit tests with coverage
npm run test:e2e      # E2E tests
npm run build         # Build
```

## Quality Gates

A pull request to `dev` or `master` must pass the `CI` workflow before it can merge:

- **Precheck**: dependency review (high-severity vulnerabilities, license allow-list, OpenSSF Scorecard), advisory `npm audit`, Prettier, oxlint, and `tsc`.
- **Verify**: build, unit tests, and e2e tests on Node 24 and Node 26. Node 24 also produces the coverage and Sonar test execution reports.
- **CodeQL**: the `javascript-typescript` and `actions` analyses with the `security-and-quality` query suite.
- **SonarQube (OIDC)**: secretless analysis that reuses the CI coverage and test reports and evaluates the quality gate.

Run the same checks locally before opening a pull request:

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:cov
npm run test:e2e
npm run build
```

CodeQL and SonarQube run in CI only. Fork pull requests skip the SonarQube job and the test annotations because GitHub gives them a read-only token.

## Pull Request Process

1. Create a branch from `dev`.
2. Make focused changes with clear commit messages.
3. Add or update tests for behavior changes.
4. Run the quality checks above locally.
5. Open a pull request using the PR template.
6. Make sure CI checks pass.

## Commit Messages

This project uses [Conventional Commits](https://www.conventionalcommits.org/) and enforces them with commitlint.

Examples:

- `feat(auth): add jwt guard`
- `fix(users): handle missing profile`
- `docs(readme): update setup steps`

## Code Style

- Follow the existing project structure and naming conventions.
- Keep changes small and focused.
- Prefer tests that cover the changed behavior.
- The project is ESM: relative imports end in `.js`, and `__dirname` is replaced by `import.meta.dirname`.
- Tests run on Vitest; mocks are `vi.fn()`, not `jest.fn()`.
