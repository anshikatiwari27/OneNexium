# AWS credentials and secrets (OneNexium)

**Do not commit real credentials to git.** This document describes *what* exists and gives a **template** you copy locally.

## Local file (your machine only)

1. Copy **`AWS_CREDENTIALS.local.template.env`** → **`AWS_CREDENTIALS.local.env`** (gitignored).
2. Replace every `CHANGEME` and uncomment lines you need.
3. Never paste **PEM private keys** or **long-lived access keys** into markdown or any tracked file.

For **resource IDs and public endpoints** (VPC, ARNs, EIPs, ALB DNS), use **`onenexium-infra-vars.env`** (repo root) and **[`AWS_INFRASTRUCTURE.md`](./AWS_INFRASTRUCTURE.md)** in this folder.

## Where secrets should live

| Kind | Recommended storage |
|------|---------------------|
| IAM access keys (human / CI) | `~/.aws/credentials`, env on runner secrets, or **IAM Identity Center (SSO)** |
| SSH `.pem` | Encrypted disk only; paths referenced in your local `.env`, not the key body |
| DB password, Redis, API keys, OAuth | **AWS Secrets Manager** `onenexium/platform/*` |
| Cloudflare token | Local `.env` or CI secret; **`CF_ZONE_ID`** is already in `onenexium-infra-vars.env` (non-secret) |

## Secrets Manager names (`onenexium/platform/`)

Verify in the AWS console; list may grow.

| Secret | Purpose |
|--------|---------|
| `DATABASE_URL` | PostgreSQL (includes credentials) |
| `REDIS_URL` | ElastiCache |
| `NEXTAUTH_SECRET` | NextAuth |
| `MCP_AUTH_TOKEN` | MCP auth |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth (Auth.js: `AUTH_GOOGLE_*` after bootstrap) |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | GitHub OAuth as **two** secrets (Auth.js: `AUTH_GITHUB_*` after bootstrap) |
| `github` | **Optional:** single JSON secret with OAuth pair — keys `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`, or `client_id` / `client_secret`, or `github client id` / `github client secret` (any spacing/case). Callback: `${AUTH_URL}/api/auth/callback/github` |
| `ANTHROPIC_API_KEY` | LLM API |
| `ANTHROPIC_MODEL_OPUS` | Optional override: Opus model id (must exist in `GET /v1/models`) |
| `ANTHROPIC_MODEL_SONNET` | Optional override: Sonnet model id |
| `ANTHROPIC_MODEL_HAIKU` | Optional override: Haiku model id (wrong snapshot ids break Haiku-tier turns) |
| `AWS_REGION`, `ECR_REGISTRY`, `S3_BUCKET`, `RUNTIME_EC2_IP` | App / deploy config |
| `SES_FROM_EMAIL`, `SES_CONFIGURATION_SET` | Amazon SES (legacy single From + optional configuration set) |
| `EMAIL_FROM_AUTH`, `EMAIL_FROM_ALERTS`, `EMAIL_REPLY_TO` | SES From / Reply-To split (see **`docs/SES_MAIL_SYSTEM.md`**) |
| `SES_CONFIGURATION_SET_AUTH`, `SES_CONFIGURATION_SET_NOTIFICATIONS` | SES configuration sets for auth vs notifications |
| `SES_REPLY_TO` | Maps to `AWS_SES_REPLY_TO` (alternate Reply-To secret name) |
| `URL` | Canonical site / Auth base URL (bootstrap maps to `AUTH_URL` / `NEXTAUTH_URL`; preferred over `APP_URL`) |
| `APP_URL`, `NEXTAUTH_URL` | Legacy aliases for the same base URL (used if `URL` is absent) |
| `APPS_DOMAIN` | Hostname **suffix** for generated tenant sites, e.g. `sites.onenexium.com` (URLs: `https://{sub}.sites.onenexium.com`). Must match Traefik/DNS on the runtime host; see `server/lib/tenant-app-host.ts` and `docs/AWS_INFRASTRUCTURE.md`. |
| `MCP_SERVER_URL`, `SITES_DOMAIN` | Other canonical URLs (see **Platform_deployement.md**) |
| `RUNTIME_SSH_KEY` | Optional; only if Platform SSHs to Runtime (**INFRASTRUCTURE_REMAINING.md**) |

**CLI example (replace value):**

```bash
aws secretsmanager put-secret-value \
  --secret-id "onenexium/platform/ANTHROPIC_API_KEY" \
  --secret-string "YOUR_KEY" \
  --region ap-south-1
```

**Anthropic model ids (SM, optional but recommended in prod):** Bootstrap maps `onenexium/platform/ANTHROPIC_MODEL_{OPUS,SONNET,HAIKU}` to `ANTHROPIC_MODEL_*` env vars (see `server/secrets/bootstrap-runtime-env.ts`). Use snapshot ids that appear in the Anthropic **GET /v1/models** list for your org; defaults in code are `claude-opus-4-1-20250805`, `claude-sonnet-4-5-20250929`, `claude-haiku-4-5-20251001`.

From the repo, after `source .env` (so `AWS_REGION` / `AWS_SECRETS_PREFIX` match production):

```bash
./scripts/sync-anthropic-model-secrets.sh
```

That script creates the three secrets if missing, otherwise overwrites with the same canonical ids.

**Tenant app hostname (`APPS_DOMAIN`):** set the public suffix for user sites (default `sites.onenexium.com`):

```bash
./scripts/sync-apps-domain-secret.sh
# or: ./scripts/sync-apps-domain-secret.sh sites.onenexium.com
```

Then **restart the platform** (or wait for the next cold boot) so `bootstrapRuntimeSecrets` reloads. Set the **same** `APPS_DOMAIN` in the AI core process environment (it does not read Secrets Manager by itself).

## EC2 / runtime

- **Platform** and **Runtime** use **instance IAM roles** for S3, Secrets Manager, SES, ECR — not access keys on the instances.
- **GitHub Actions** deploy keys: **GITHUB_CONNECTION.md**.

## Related docs

- **[`AUTH_EMAIL_VERIFICATION.md`](./AUTH_EMAIL_VERIFICATION.md)** — signup verification + password reset flows
- **[`AWS_INFRASTRUCTURE.md`](./AWS_INFRASTRUCTURE.md)** — architecture and non-secret references  
- **`IMPLEMENTATION_GUIDE.md`** (if present in repo) § Secrets Manager  
- **`USER_GUIDE.md`** (if present in repo) — day-2 operations  
