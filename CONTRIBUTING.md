# Contributing

Thanks for your interest in contributing to this project.

## Before You Start

- Search existing [issues](https://github.com/xVnDev/nestjs-boilerplate/issues) and pull requests before creating a new one.
- For larger changes, open an issue first to discuss the approach.

## Development Setup

### Prerequisites

- Node.js `>=24`
- npm

### Setup

```bash
git clone https://github.com/xVnDev/nestjs-boilerplate.git
cd nestjs-boilerplate
npm ci
```

### Useful Commands

```bash
npm run start:dev     # Run in watch mode
npm run lint          # Lint
npm run lint:fix      # Lint and auto-fix
npm run format        # Format
npm run typecheck     # Type check
npm run test          # Unit tests
npm run test:e2e      # E2E tests
npm run test:cov      # Coverage
npm run build         # Build
```

## Pull Request Process

1. Create a branch from `dev`.
2. Make focused changes with clear commit messages.
3. Add or update tests for behavior changes.
4. Run lint, typecheck, tests, and build locally.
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
