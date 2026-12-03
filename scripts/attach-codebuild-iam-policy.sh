#!/usr/bin/env bash
# Attach CodeBuild + CloudWatch Logs permissions to the platform EC2 role.
# MUST be run with credentials that can call iam:PutRolePolicy (e.g. admin user/role).
# The onenexium-platform EC2 instance role cannot attach policies to itself.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
POLICY_DOC="$ROOT/docs/iam-codebuild-platform-policy.json"
ROLE_NAME="${IAM_ROLE_NAME:-onenexium-platform-role}"
POLICY_NAME="${IAM_POLICY_NAME:-OneNexiumCodeBuildAndBuildLogs}"

if [[ ! -f "$POLICY_DOC" ]]; then
  echo "Missing $POLICY_DOC" >&2
  exit 1
fi

if ! aws iam get-role --role-name "$ROLE_NAME" &>/dev/null; then
  echo "This shell cannot call iam:GetRole. Use an admin principal (not the EC2 instance role), then:" >&2
  echo "  export AWS_PROFILE=your-admin-profile" >&2
  echo "  aws iam put-role-policy \\" >&2
  echo "    --role-name $ROLE_NAME \\" >&2
  echo "    --policy-name $POLICY_NAME \\" >&2
  echo "    --policy-document file://$POLICY_DOC" >&2
  exit 1
fi

aws iam put-role-policy \
  --role-name "$ROLE_NAME" \
  --policy-name "$POLICY_NAME" \
  --policy-document "file://$POLICY_DOC"

echo "OK: inline policy ${POLICY_NAME} attached to ${ROLE_NAME}. Re-run: npm run test:mcp"
