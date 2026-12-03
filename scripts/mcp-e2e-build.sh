#!/usr/bin/env bash
#
# MCP build pipeline smoke (AI core + AWS) — no Next.js, no Claude.
#
# Order (must match app behavior before CodeBuild — see server/ai/sync-project-to-s3.ts):
#   health → create_project → write_file → sync_project_to_aws → trigger_build → poll
#
# Full *product* flow (what “sample project in the app” does):
#   1) User / E2E creates a project row + builder scaffold (createProject → MCP create_project).
#   2) User sends a chat; Claude may edit files via MCP (codegen on AI core disk).
#   3) Claude calls trigger_build → platform runs sync_project_to_aws then MCP trigger_build
#      (app/api/ai/chat/route.ts + buildWithHealing in server/ai/self-healing.ts).
#   4) CodeBuild (job from AI core) builds a Docker image and pushes to ECR
#      (see get_build_status / build log tail — image tag often matches project id).
#   5) On success, chat emits live_url = https://{subdomain}.{APPS_DOMAIN} and save_project_state.
#   6) Serving that URL on the edge (runtime EC2, Traefik, container start) is a *separate*
#      deploy stage; MCP also exposes deploy/* tools (build_docker_image, start_container,
#      register_traefik_route) not used by this script. docs/AWS_INFRASTRUCTURE.md § tenant sites.
#
# This script proves: S3 upload + CodeBuild terminal success (and typically ECR push in logs).
# For browser + Claude + live_url, use: npm run test:e2e:claude-deploy
#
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
  [[ -n "${MCP_BASE_URL:-}" ]] || MCP_BASE_URL="$(aws secretsmanager get-secret-value --secret-id "${PREFIX}/MCP_BASE_URL" --region "$REGION" --query SecretString --output text 2>/dev/null | tr -d '\r' || true)"
  [[ -n "${MCP_AUTH_TOKEN:-}" ]] || MCP_AUTH_TOKEN="$(aws secretsmanager get-secret-value --secret-id "${PREFIX}/MCP_AUTH_TOKEN" --region "$REGION" --query SecretString --output text 2>/dev/null | tr -d '\r' || true)"
fi

MCP_BASE_URL="${MCP_BASE_URL%%/}"
if [[ -z "$MCP_BASE_URL" || -z "$MCP_AUTH_TOKEN" ]]; then
  echo "Set MCP_BASE_URL and MCP_AUTH_TOKEN." >&2
  exit 1
fi

PID="${PROJECT_ID:-e2e-smoke-$(date +%s)}"
POLL_SEC="${E2E_POLL_SEC:-5}"
MAX_POLLS="${E2E_MAX_POLLS:-72}"

echo "MCP_BASE_URL=$MCP_BASE_URL"
echo "project_id=$PID"
echo ""

post() {
  local path="$1"
  local body="$2"
  local out="$3"
  curl -sS -o "$out" -w "%{http_code}" -X POST "${MCP_BASE_URL}${path}" \
    -H "Authorization: Bearer ${MCP_AUTH_TOKEN}" \
    -H "Content-Type: application/json" \
    -d "$body"
}

echo "=== 1) GET /health ==="
curl -sS -H "Authorization: Bearer ${MCP_AUTH_TOKEN}" "${MCP_BASE_URL}/health" | head -c 300
echo -e "\n"

echo "=== 2) create_project ==="
H=$(post "/workspace/tools/create_project" "{\"project_id\": \"${PID}\", \"template\": \"nextjs-base\"}" /tmp/e2e_1.json)
echo "HTTP $H"
head -c 500 /tmp/e2e_1.json
echo -e "\n"

echo "=== 3) write_file ==="
H=$(post "/codegen/tools/write_file" "{\"project_id\": \"${PID}\", \"file_path\": \"e2e-mark.txt\", \"content\": \"e2e $(date -Iseconds)\"}" /tmp/e2e_2.json)
echo "HTTP $H"
cat /tmp/e2e_2.json
echo -e "\n"

echo "=== 4) sync_project_to_aws (matches platform before trigger_build) ==="
H=$(post "/infra/tools/sync_project_to_aws" "{\"project_id\": \"${PID}\"}" /tmp/e2e_3.json) || true
echo "HTTP $H"
cat /tmp/e2e_3.json
echo -e "\n"
if [[ "$H" != "200" ]]; then
  echo "FATAL: sync failed — CodeBuild would build stale/empty S3." >&2
  exit 1
fi

echo "=== 5) trigger_build ==="
H=$(post "/build/tools/trigger_build" "{\"project_id\": \"${PID}\", \"attempt\": 1}" /tmp/e2e_4.json) || true
echo "HTTP $H"
cat /tmp/e2e_4.json
echo -e "\n"
if [[ "$H" != "200" ]]; then
  echo "FATAL: trigger_build failed" >&2
  exit 1
fi

JOB_ID=$(python3 -c "import json; d=json.load(open('/tmp/e2e_4.json')); print(d.get('result',{}).get('jobId') or '')")
if [[ -z "$JOB_ID" ]]; then
  echo "FATAL: no jobId in response" >&2
  exit 1
fi
echo "job_id=$JOB_ID"
echo ""
echo "=== 6) poll get_build_status (max ${MAX_POLLS} x ${POLL_SEC}s) ==="
for i in $(seq 1 "$MAX_POLLS"); do
  H=$(post "/build/tools/get_build_status" "{\"job_id\": \"${JOB_ID}\"}" /tmp/e2e_s.json) || true
  ST=$(python3 -c "import json; d=json.load(open('/tmp/e2e_s.json')); print(d.get('result',{}).get('status') or '?')" 2>/dev/null || echo "?")
  echo "poll $i: HTTP $H status=$ST"
  if [[ "$ST" == "succeeded" || "$ST" == "failed" ]]; then
    echo "Terminal state: $ST"
    python3 -m json.tool < /tmp/e2e_s.json 2>/dev/null || cat /tmp/e2e_s.json
    echo ""
    echo "=== get_build_errors (tail for debugging) ==="
    post "/build/tools/get_build_errors" "{\"job_id\": \"${JOB_ID}\"}" /tmp/e2e_e.json >/dev/null || true
    head -c 1200 /tmp/e2e_e.json 2>/dev/null || true
    echo -e "\n"
    echo "E2E poll finished (terminal: $ST)."
    if [[ "$ST" == "succeeded" ]]; then
      echo ""
      echo "=== Deploy artifact (AWS) ==="
      echo "The Next.js app was: synced to S3 → CodeBuild → Docker image pushed to ECR."
      ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text 2>/dev/null || true)"
      [[ -z "$ACCOUNT_ID" || "$ACCOUNT_ID" == "None" ]] && ACCOUNT_ID="268054298224"
      echo "Image reference (see naming line in the log tail above):"
      echo "  ${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com/onenexium/user-apps:${PID}"
      echo "Running that image on the runtime EC2/Traefik is a separate step; this script stops at a successful ECR push."
      if [[ "${E2E_VERIFY_ECR:-0}" == "1" ]]; then
        echo ""
        echo "E2E_VERIFY_ECR=1: aws ecr describe-images (needs ecr:DescribeImages on the instance role)…"
        aws ecr describe-images --repository-name onenexium/user-apps --region "$REGION" \
          --image-ids "imageTag=${PID}" --output table 2>&1 || echo "(describe-images failed — OK if IAM does not allow it)"
      fi
      exit 0
    fi
    exit 1
  fi
  sleep "$POLL_SEC"
done

echo "Timeout waiting for terminal build status (still building or stuck)." >&2
exit 2
