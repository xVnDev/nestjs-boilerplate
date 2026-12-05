# Production Deploy Runbook

This runbook covers production deploy, verification, rollback, and backup/restore for `nestjs-ddd`.

## Prerequisites

- Access to the protected GitHub `production` environment (required reviewers).
- CI secrets configured (no secrets in repo/image): `AWS_DEPLOY_ROLE_ARN`, `AWS_REGION`, `REGISTRY`, and any runtime app secrets used by the target environment.
- Runtime env file prepared on the target host/secret store from `.env.production.example` (placeholders replaced outside git).
- Docker image built by `.github/workflows/deploy.yml` from a `vX.Y.Z` tag.
- Observability endpoints available (`/health`, `/metrics` when enabled) and alert channels configured per P09.

## Secret handling

- Secrets live only in GitHub Actions secrets and runtime environment/secret stores.
- Never commit `.env.production`, private keys, tokens, or credentials.
- Never pass secrets as Docker build args. The workflow passes only non-sensitive `APP_VERSION`.
- The container smoke check (`npm run test:container` / `scripts/container-smoke.mjs`) fails if a secret marker appears in image layers.

## Deploy (CI/CD)

1. Confirm `dev`/release candidate is green.
2. Create/push a release tag (the `v1.0.0` tag already exists; use the next `vX.Y.Z` tag for future releases):
   ```bash
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```
3. GitHub Actions runs `.github/workflows/deploy.yml` on `ubuntu-latest`:
   - `npm ci --ignore-scripts`
   - `npm run lint`
   - `npm run typecheck`
   - `npm run test:unit`
   - `npm run test:e2e`
   - `npm run test:cov`
   - `npm audit --omit=dev --audit-level=high`
   - Docker build (runtime target, non-secret `APP_VERSION` build arg only)
   - Push image
   - Deploy (OIDC credentials, protected `production` environment)
4. Approve the protected `production` environment when prompted.

## Manual/runtime deploy (compose)

On the target host with runtime secrets injected:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production config
docker compose -f docker-compose.prod.yml --env-file .env.production pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d
```

## Verification

1. Health:
   ```bash
   curl -fsS http://127.0.0.1:3000/health
   ```
   Expected: `{"status":"ok"}`.
2. Metrics (if enabled, authorized):
   ```bash
   curl -fsS -H "x-metrics-token: $METRICS_AUTH_TOKEN" http://127.0.0.1:3000/metrics | head
   ```
3. Logs/alerts:
   - Confirm structured logs show normal startup and no secret values.
   - Confirm P09 alert channels (Telegram/Slack/Discord/email, as configured) are healthy.
   - Watch Prometheus/OTel signals for error-rate/latency regressions after deploy.
4. Smoke the deployed image locally/CI when needed:
   ```bash
   npm run test:container
   ```

## Rollback

1. Identify the previous known-good tag/image (example: `v1.0.0`).
2. Re-deploy the previous image tag:
   ```bash
   export APP_VERSION=v1.0.0
   docker compose -f docker-compose.prod.yml --env-file .env.production pull
   docker compose -f docker-compose.prod.yml --env-file .env.production up -d
   ```
   Or re-run the deploy workflow using the previous release tag.
3. Verify rollback:
   ```bash
   curl -fsS http://127.0.0.1:3000/health
   ```
   Then confirm metrics/alerts return to baseline.
4. Record incident details and do not rotate/reuse leaked credentials in git; rotate via secret store if exposure is suspected.

## Backup and restore

### Database backup

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" > backup-$(date +%Y%m%d%H%M%S).sql
```

### Database restore (DR)

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" < backup-YYYYMMDDHHMMSS.sql
```

After restore:

```bash
curl -fsS http://127.0.0.1:3000/health
```

Verify application reads/writes and check metrics/alerts for errors.

### Redis

Redis is used for cache/rate-limit/supporting ephemeral data. Treat it as disposable unless a specific queue/cache durability requirement applies. For DR, restart Redis and let the app repopulate cache:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production restart redis
```

## DR checklist

- Restore latest verified DB backup.
- Start services with runtime env secrets.
- Verify `/health` and key auth flows.
- Verify metrics scrape and alert delivery.
- Confirm no secrets were printed in logs or baked into images.