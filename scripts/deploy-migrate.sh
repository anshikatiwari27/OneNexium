#!/usr/bin/env bash
# Run Drizzle migrations on the deploy host. Use one of:
#   - DATABASE_URL in the environment (e.g. export before SSH, or systemd/pm2 env)
#   - AWS CLI + IAM role + Secrets Manager (same as scripts/drizzle-with-sm.sh)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ -n "${DATABASE_URL:-}" ]; then
  echo "deploy-migrate: using DATABASE_URL from environment"
  exec npx drizzle-kit migrate
fi

if command -v aws >/dev/null 2>&1; then
  if aws sts get-caller-identity >/dev/null 2>&1; then
    echo "deploy-migrate: using AWS Secrets Manager (scripts/drizzle-with-sm.sh migrate)"
    exec bash scripts/drizzle-with-sm.sh migrate
  fi
fi

echo "deploy-migrate: set DATABASE_URL for the deploy user/session, or ensure AWS CLI + IAM can read ${AWS_SECRETS_PREFIX:-onenexium/platform}/DATABASE_URL" >&2
exit 1
