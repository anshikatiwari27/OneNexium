#!/usr/bin/env bash
# Upsert APPS_DOMAIN in AWS Secrets Manager.
# Value = hostname suffix for tenant apps, e.g. sites.onenexium.com
#
# Usage: ./scripts/sync-apps-domain-secret.sh [sites.onenexium.com]
# Requires: AWS CLI, secretsmanager:PutSecretValue, CreateSecret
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

VALUE="${1:-${APPS_DOMAIN_VALUE:-sites.onenexium.com}}"
VALUE="${VALUE#https://}"
VALUE="${VALUE#http://}"
VALUE="${VALUE%%/*}"

put_or_create() {
  local suffix="$1"
  local val="$2"
  local id="${PREFIX}/${suffix}"
  if out=$(aws secretsmanager put-secret-value --secret-id "$id" --secret-string "$val" --region "$REGION" 2>&1); then
    echo "Updated $id"
  elif echo "$out" | grep -qiE 'ResourceNotFoundException|not found|does not exist|can.t find|Secret.*not found'; then
    echo "Creating $id"
    aws secretsmanager create-secret --name "$id" --secret-string "$val" --region "$REGION" >/dev/null
    echo "Created $id"
  else
    echo "$out" >&2
    exit 1
  fi
}

put_or_create "APPS_DOMAIN" "$VALUE"
echo "Done. ${PREFIX}/APPS_DOMAIN = ${VALUE}"
echo "Set the same on the AI core host: APPS_DOMAIN=${VALUE}"
