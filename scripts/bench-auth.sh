#!/usr/bin/env bash
#
# Baseline benchmark for the auth -> authz path (Phase 0.2 of
# docs/roadmap/auth-hardening.md).
#
# Runs the three routes the roadmap measures against a running app:
#
#   GET  /me             session cookie or bearer token
#   POST /auth/sign-in   email and password in the body
#   GET  /users          session cookie or bearer token (staff)
#
# It uses `oha` when it is installed and falls back to `autocannon`
# (through `npx` when the binary is missing), printing one TSV row per
# route: p50, p95, p99 (ms), requests/second and errors.
#
# Environment:
#   BASE_URL            default http://localhost:3000
#   RATE                requests per second, default 10
#   DURATION            how long each route runs, default 30s
#   BENCH_ROUTES        comma-separated subset, default me,sign-in,users
#   BENCH_COOKIE        Cookie header value (for /me and /users)
#   BENCH_TOKEN         bearer token (used when BENCH_COOKIE is empty)
#   BENCH_EMAIL         sign-in address
#   BENCH_PASSWORD      sign-in password
#   BENCH_SIGN_IN_BODY  full JSON body; overrides BENCH_EMAIL/PASSWORD
#   AUTOCANNON_CMD      autocannon command, default "npx --yes autocannon"
#   CONNECTIONS         autocannon connections, default 50
#   OHA_CMD             oha command, default "oha"
#
# Example:
#   BENCH_COOKIE='__Host-sid=...' RATE=50 DURATION=30s npm run bench:auth
#
set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
RATE="${RATE:-10}"
DURATION="${DURATION:-30s}"
BENCH_ROUTES="${BENCH_ROUTES:-me,sign-in,users}"
BENCH_COOKIE="${BENCH_COOKIE:-}"
BENCH_TOKEN="${BENCH_TOKEN:-}"
BENCH_EMAIL="${BENCH_EMAIL:-}"
BENCH_PASSWORD="${BENCH_PASSWORD:-}"
BENCH_SIGN_IN_BODY="${BENCH_SIGN_IN_BODY:-}"
AUTOCANNON_CMD="${AUTOCANNON_CMD:-npx --yes autocannon}"
OHA_CMD="${OHA_CMD:-oha}"
CONNECTIONS="${CONNECTIONS:-50}"

BASE_URL="${BASE_URL%/}"
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT

# Pick the load generator once, so every route uses the same one.
if command -v "$OHA_CMD" >/dev/null 2>&1; then
  TOOL=oha
elif command -v "${AUTOCANNON_CMD%% *}" >/dev/null 2>&1; then
  TOOL=autocannon
elif [[ "$AUTOCANNON_CMD" = "npx --yes autocannon" ]] && command -v npx >/dev/null 2>&1; then
  TOOL=autocannon
else
  echo "bench-auth: install oha (https://github.com/hatoo/oha) or autocannon" >&2
  echo "            or set AUTOCANNON_CMD/OHA_CMD to the binary to use." >&2
  exit 1
fi

# The auth header for the two signed-in routes.
auth_header() {
  if [[ -n "$BENCH_COOKIE" ]]; then
    printf 'Cookie: %s' "$BENCH_COOKIE"
  elif [[ -n "$BENCH_TOKEN" ]]; then
    printf 'Authorization: Bearer %s' "$BENCH_TOKEN"
  fi
}

# One line of the result table. `$1` route, `$2` load, `$3` result file.
print_row() {
  local route="$1" level="$2" file="$3"

  if [[ "$TOOL" = oha ]]; then
    node -e '
      const fs = require("node:fs");
      const r = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      const p = r.latencyPercentiles ?? {};
      const ms = (k) => (typeof p[k] === "number" ? (p[k] * 1000).toFixed(2) : "-");
      const failed = Object.entries(r.statusCodeDistribution ?? {})
        .filter(([code]) => Number(code) >= 400)
        .reduce((total, [, count]) => total + count, 0);
      const errors = failed + Object.values(r.errorDistribution ?? {})
        .reduce((total, count) => total + count, 0);
      const rps = typeof r.summary?.requestsPerSecond === "number"
        ? r.summary.requestsPerSecond.toFixed(1)
        : "-";
      console.log([ms("50"), ms("95"), ms("99"), rps, errors].join("\t"));
    ' "$file"
  else
    node -e '
      const fs = require("node:fs");
      const r = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
      const l = r.latency ?? {};
      const ms = (v) => (typeof v === "number" ? v.toFixed(2) : "-");
      const errors = (r.errors ?? 0) + (r.timeouts ?? 0) + (r.non2xx ?? 0);
      const rps = typeof r.requests?.average === "number"
        ? r.requests.average.toFixed(1)
        : "-";
      console.log([ms(l.p50), ms(l.p97_5), ms(l.p99), rps, errors].join("\t"));
    ' "$file"
  fi | awk -v route="$route" -v level="$level" 'BEGIN { OFS = "\t" } { print route, level, $0 }'
}

run_oha() {
  local method="$1" url="$2" header="$3" body="$4" out="$5"
  local args=(--json -z "$DURATION" -q "$RATE" -m "$method")

  [[ -n "$header" ]] && args+=(-H "$header")
  if [[ -n "$body" ]]; then
    args+=(-H 'Content-Type: application/json' -d "$body")
  fi

  "$OHA_CMD" "${args[@]}" "$url" >"$out"
}

run_autocannon() {
  local method="$1" url="$2" header="$3" body="$4" out="$5"
  local args=(-j -d "$(duration_seconds "$DURATION")" -R "$RATE" -c "$CONNECTIONS" -m "$method")

  # autocannon takes headers as `Key=Value`.
  [[ -n "$header" ]] && args+=(-H "${header/:/=}")
  if [[ -n "$body" ]]; then
    args+=(-H 'Content-Type=application/json' -b "$body")
  fi

  # The command may carry arguments ("npx --yes autocannon").
  $AUTOCANNON_CMD "${args[@]}" "$url" >"$out"
}

duration_seconds() {
  local value="$1"
  case "$value" in
    *ms) echo $(( ${value%ms} / 1000 > 0 ? ${value%ms} / 1000 : 1 )) ;;
    *s) echo "${value%s}" ;;
    *m) echo $(( ${value%m} * 60 )) ;;
    *h) echo $(( ${value%h} * 3600 )) ;;
    *) echo "$value" ;;
  esac
}

route_enabled() {
  case ",$BENCH_ROUTES," in
    *",$1,"*) return 0 ;;
    *) return 1 ;;
  esac
}

method="GET"
header="$(auth_header)"
body=""
failed=0

echo "bench-auth: $TOOL, base $BASE_URL, ${RATE} req/s for ${DURATION}" >&2
printf 'route\tload\tp50_ms\tp95_ms\tp99_ms\trps\terrors\n'

if route_enabled me; then
  if [[ -z "$header" ]]; then
    echo "bench-auth: skipping /me (set BENCH_COOKIE or BENCH_TOKEN)" >&2
  else
    url="$BASE_URL/me"
    file="$TMP_DIR/me.json"
    if [[ "$TOOL" = oha ]]; then run_oha GET "$url" "$header" "" "$file"; else run_autocannon GET "$url" "$header" "" "$file"; fi
    print_row "/me" "$RATE" "$file"
  fi
fi

if route_enabled sign-in; then
  if [[ -z "$BENCH_SIGN_IN_BODY" ]] && { [[ -z "$BENCH_EMAIL" ]] || [[ -z "$BENCH_PASSWORD" ]]; }; then
    echo "bench-auth: skipping /auth/sign-in (set BENCH_EMAIL and BENCH_PASSWORD)" >&2
    failed=1
  else
    body="${BENCH_SIGN_IN_BODY:-$(printf '{"email":"%s","password":"%s"}' "$BENCH_EMAIL" "$BENCH_PASSWORD")}"
    url="$BASE_URL/auth/sign-in"
    file="$TMP_DIR/sign-in.json"
    if [[ "$TOOL" = oha ]]; then run_oha POST "$url" "" "$body" "$file"; else run_autocannon POST "$url" "" "$body" "$file"; fi
    print_row "/auth/sign-in" "$RATE" "$file"
  fi
fi

if route_enabled users; then
  if [[ -z "$header" ]]; then
    echo "bench-auth: skipping /users (set BENCH_COOKIE or BENCH_TOKEN)" >&2
  else
    url="$BASE_URL/users"
    file="$TMP_DIR/users.json"
    if [[ "$TOOL" = oha ]]; then run_oha GET "$url" "$header" "" "$file"; else run_autocannon GET "$url" "$header" "" "$file"; fi
    print_row "/users" "$RATE" "$file"
  fi
fi

if [[ "$failed" -ne 0 ]]; then
  exit 1
fi
