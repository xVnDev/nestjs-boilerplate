# Performance Baseline

> Baseline values only — **not enforced SLOs**. The benchmark job is informational/non-blocking (`continue-on-error: true`) until these numbers are validated on representative production-like infrastructure.

## Environment

- Date: 2026-12-05
- Node: v26.13.0
- OS: Windows (local dev capture; CI uses `ubuntu-latest`)
- Tool: `autocannon` (devDependency) via `npm run benchmark`
- Seed: `20261205` (deterministic placeholder payloads, no real credentials/PII)
- Duration: 2s per scenario
- Connections: 5
- Target: local stub HTTP server (shape baseline for script/format; re-run against built production image for release-grade numbers)

## Scenarios

| Scenario | Method | Path | Notes |
| --- | --- | --- | --- |
| health | GET | `/health` | Liveness/readiness path |
| login | POST | `/auth/login` | Placeholder credentials (`@example.invalid`) |
| users-read | GET | `/admin/users?page=1&limit=10` | Representative read query |

## Baseline metrics

| Scenario | Requests/sec (avg) | p50 latency (ms) | p95 latency (ms) | p99 latency (ms) | Errors | Non-2xx |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| health | 100480 | 0 | 0 | 0 | 0 | 0 |
| login | 90208 | 0 | 0 | 0 | 0 | 180378 |
| users-read | 97568 | 0 | 0 | 0 | 0 | 0 |

Notes:
- `login` returns non-2xx by design in this stub run (401) to exercise the route without real credentials.
- Latency p50/p95/p99 are reported as 0ms by autocannon at this local throughput scale; treat as sub-millisecond.
- Re-run against the production container/image for meaningful release numbers.

## Reproduction

```bash
# 1) Start the app (or production container) on http://127.0.0.1:3000
npm run start:prod

# 2) Run the benchmark (JSON output)
npm run benchmark -- --url http://127.0.0.1:3000 --duration 30 --connections 10 --json --out benchmark-results.json

# 3) Inspect results
cat benchmark-results.json
```

For a quick local smoke (non-blocking, no server required to validate script wiring):

```bash
npm run benchmark -- --dry-run --duration 5 --json --out benchmark-results.json
```