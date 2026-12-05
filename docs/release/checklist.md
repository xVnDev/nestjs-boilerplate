# Release Verification Checklist

Use this checklist before creating the `v1.0.0` tag. The `release:check` script
automates the static invariants; the full suite must also be green.

## Pre-tag checks

- [ ] Working tree is clean except for intended release changes.
- [ ] `npm run test:cov` passes with coverage thresholds enforced.
- [ ] `npm run test:e2e` passes.
- [ ] `npm run compliance:check` reports all nine roadmap §11 controls reconciled.
- [ ] `npm run docs:check` passes with no broken links.
- [ ] `npm run release:check` passes (static invariants).
- [ ] `npm run release:check -- --run-tests` passes (unit, coverage and E2E).
- [ ] `package.json`, `package-lock.json` and the `README.md` badge all read `1.0.0`.
- [ ] `CHANGELOG.md` has a dated `[1.0.0]` section and an `[Unreleased]` section.
- [ ] No pre-release candidate references remain in docs.
- [ ] `git tag --list 'v1.0.0'` is empty — the tag must be created only by `P09-10d`.
- [ ] No secrets or PII are present in tracked files (the script scans them).

## Tagging (only in `P09-10d`)

- [ ] The release PR for `P09-10a`…`P09-10c` is merged into `dev`.
- [ ] Create an annotated tag on the merge commit:
      `git tag -a v1.0.0 -m "nestjs-ddd v1.0.0 — see CHANGELOG.md"`.
- [ ] Push the tag: `git push origin v1.0.0`.
- [ ] `git tag --list 'v1.0.0'` shows exactly one tag.
- [ ] `git for-each-ref refs/tags/v1.0.0 --format='%(objecttype)'` prints `tag`.

> Creating an annotated tag is intentionally non-idempotent: `release:check`
> fails if `v1.0.0` already exists, so it cannot silently retag a different
> commit.
