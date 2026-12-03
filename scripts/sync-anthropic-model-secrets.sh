#!/usr/bin/env bash
# Upsert Anthropic model id secrets in AWS Secrets Manager.
# Values must match GET https://api.anthropic.com/v1/models for your org.
# Keep in sync with server/ai/model-routing.ts DEFAULT_MODELS.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [[ -f "$ROOT/.env" ]]; then
  set -a
  # shellcheck disable=SC1090
  source "$ROOT/.env"
  set +a
fi

REGION="${AWS_REGION:-ap-south-1}"
PREFIX="${AWS_SECRETS_PREFIX:-onenexium/platform}"
PREFIX="${PREFIX%/}"

# Canonical snapshot ids (see model-routing.ts)
declare -A MODELS=(
  [ANTHROPIC_MODEL_OPUS]="claude-opus-4-1-20250805"
  [ANTHROPIC_MODEL_SONNET]="claude-sonnet-4-5-20250929"
  [ANTHROPIC_MODEL_HAIKU]="claude-haiku-4-5-20251001"
)

put_or_create() {
  local suffix="$1"
  local value="$2"
  local id="${PREFIX}/${suffix}"
  if aws secretsmanager describe-secret --secret-id "$id" --region "$REGION" &>/dev/null; then
    echo "Updating $id"
    aws secretsmanager put-secret-value --secret-id "$id" --secret-string "$value" --region "$REGION" >/dev/null
  else
    echo "Creating $id"
    aws secretsmanager create-secret --name "$id" --secret-string "$value" --region "$REGION" >/dev/null
  fi
}

for key in ANTHROPIC_MODEL_OPUS ANTHROPIC_MODEL_SONNET ANTHROPIC_MODEL_HAIKU; do
  put_or_create "$key" "${MODELS[$key]}"
done

echo "Done. Model secrets under ${PREFIX}/ANTHROPIC_MODEL_* are set to catalog ids."
