#!/usr/bin/env bash
# End-to-end smoke: platform → AI core (health, list_files, write_file).
# Requires AWS creds if MCP_* are only in Secrets Manager.
# Usage: from repo root, `bash scripts/mcp-smoke.sh` (optional PROJECT_ID=uuid)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1090
  source .env
  set +a
fi

REGION="${AWS_REGION:-ap-south-1}"
PREFIX="${AWS_SECRETS_PREFIX:-onenexium/platform}"
PREFIX="${PREFIX%/}"

if [[ -z "${MCP_BASE_URL:-}" || -z "${MCP_AUTH_TOKEN:-}" ]]; then
  echo "Loading MCP_BASE_URL and MCP_AUTH_TOKEN from Secrets Manager…"
  if [[ -z "${MCP_BASE_URL:-}" ]]; then
    MCP_BASE_URL="$(aws secretsmanager get-secret-value --secret-id "${PREFIX}/MCP_BASE_URL" --region "$REGION" --query SecretString --output text 2>/dev/null | tr -d '\r' || true)"
  fi
  if [[ -z "${MCP_AUTH_TOKEN:-}" ]]; then
    MCP_AUTH_TOKEN="$(aws secretsmanager get-secret-value --secret-id "${PREFIX}/MCP_AUTH_TOKEN" --region "$REGION" --query SecretString --output text 2>/dev/null | tr -d '\r' || true)"
  fi
fi

MCP_BASE_URL="${MCP_BASE_URL%%/}"
if [[ -z "$MCP_BASE_URL" || -z "$MCP_AUTH_TOKEN" ]]; then
  echo "Set MCP_BASE_URL and MCP_AUTH_TOKEN in .env or AWS Secrets Manager (${PREFIX}/…)." >&2
  exit 1
fi

PID="${PROJECT_ID:-smoke-test-$(date +%s)}"

echo "MCP_BASE_URL=$MCP_BASE_URL"
echo "Testing project_id=$PID (legacy bearer for tools)"
echo ""

echo "=== GET /health ==="
curl -sS -H "Authorization: Bearer ${MCP_AUTH_TOKEN}" "${MCP_BASE_URL}/health" | head -c 500
echo -e "\n"

echo "=== POST workspace/tools/create_project (idempotent) ==="
curl -sS -o /tmp/mcp_c.json -w "HTTP %{http_code}\n" -X POST "${MCP_BASE_URL}/workspace/tools/create_project" \
  -H "Authorization: Bearer ${MCP_AUTH_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"project_id\": \"${PID}\", \"template\": \"nextjs-base\"}"
cat /tmp/mcp_c.json
echo -e "\n"

echo "=== POST codegen/tools/write_file ==="
curl -sS -o /tmp/mcp_w.json -w "HTTP %{http_code}\n" -X POST "${MCP_BASE_URL}/codegen/tools/write_file" \
  -H "Authorization: Bearer ${MCP_AUTH_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"project_id\": \"${PID}\", \"file_path\": \"smoke.txt\", \"content\": \"ok $(date -Iseconds)\"}"
cat /tmp/mcp_w.json
echo -e "\n"

echo "=== POST build/tools/trigger_build (may fail if CodeBuild/IAM not set) ==="
curl -sS -o /tmp/mcp_b.json -w "HTTP %{http_code}\n" -X POST "${MCP_BASE_URL}/build/tools/trigger_build" \
  -H "Authorization: Bearer ${MCP_AUTH_TOKEN}" \
  -H "Content-Type: application/json" \
  -d "{\"project_id\": \"${PID}\", \"attempt\": 1}" || true
head -c 400 /tmp/mcp_b.json 2>/dev/null || true
echo -e "\nDone."
