#!/usr/bin/env bash
# Smoke-test Auth.js from the terminal (CSRF cookie + credentials callback).
#
# Requires a running app (`npm run dev` or `npm start`). In production, AUTH_SECRET, DATABASE_URL,
# and other secrets come from AWS Secrets Manager after instrumentation bootstraps process.env;
# this script only HTTP-checks the live server — it does not read SM.
#
# Usage:
#   AUTH_SMOKE_URL=https://your-host ./scripts/auth-smoke.sh
#
# Optional: AUTH_SMOKE_EMAIL / AUTH_SMOKE_PASSWORD / AUTH_SMOKE_EXPECT_OK=1 for a full success check.

set -euo pipefail

BASE="${AUTH_SMOKE_URL:-http://localhost:3000}"
COOKIE_JAR="$(mktemp)"
trap 'rm -f "$COOKIE_JAR"' EXIT

echo "== Session (unauthenticated) =="
curl -sS "$BASE/api/auth/session" | head -c 200
echo ""

echo "== CSRF + cookie jar =="
CSRF_JSON="$(curl -sS -c "$COOKIE_JAR" "$BASE/api/auth/csrf")"
CSRF="$(node -e "console.log(JSON.parse(process.argv[1]).csrfToken)" "$CSRF_JSON")"
echo "token length: ${#CSRF}"

echo "== Providers =="
curl -sS "$BASE/api/auth/providers" | head -c 300
echo ""

EMAIL="${AUTH_SMOKE_EMAIL:-smoke@example.com}"
PASS="${AUTH_SMOKE_PASSWORD:-wrong-password}"

echo "== POST /api/auth/callback/credentials ($EMAIL) =="
BODY="$(mktemp)"
CODE="$(curl -sS -b "$COOKIE_JAR" -c "$COOKIE_JAR" -o "$BODY" -w "%{http_code}" -X POST "$BASE/api/auth/callback/credentials" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -H "X-Auth-Return-Redirect: 1" \
  --data-urlencode "csrfToken=$CSRF" \
  --data-urlencode "email=$EMAIL" \
  --data-urlencode "password=$PASS" \
  --data-urlencode "callbackUrl=$BASE/app")"
echo "HTTP $CODE"
cat "$BODY"
echo ""

URL="$(node -e "try { const j=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8')); console.log(j.url||''); } catch(e){}" "$BODY")"
if [[ "$URL" == *"error=Configuration"* ]] || [[ "$URL" == *"/api/auth/error"* ]]; then
  echo "SMOKE FAIL: got Configuration/callback error — often means authorize() threw (check DB connectivity and server logs)." >&2
  exit 1
fi

if [[ -n "${AUTH_SMOKE_PASSWORD:-}" ]] && [[ "${AUTH_SMOKE_EXPECT_OK:-}" == "1" ]]; then
  if [[ "$URL" != *"$BASE"* ]] && [[ "$URL" != "/app"* ]]; then
    echo "SMOKE FAIL: expected successful redirect after login." >&2
    exit 1
  fi
fi

echo "SMOKE OK (pipeline responds; invalid creds → CredentialsSignin, not Configuration)."
