# AI Intelligence Layer — Infrastructure & Operations

Last updated: 2026-04-25 (§9 gotcha #5 — ALB 300s, CF 100s, `ping` keepalive; `AWS_INFRASTRUCTURE` §6.1–6.2)

This document describes the AI layer that plugs OneNexium's platform into the
Claude-powered builder agent. It is an operator guide — how the pieces are
wired today, what they depend on, and what still needs to be provisioned or
rotated when we move from staging to production.

No new AWS resources are provisioned by this change. Every item marked
**ACTION** needs to happen out-of-band before a live, signed-in round-trip
will work end-to-end.

---

## 1. High-level architecture

```
         ┌────────────────────────────────────────────────────────┐
         │  Browser                                               │
         │    EditorChat (SSE consumer) + EditorPreview (iframe)  │
         └───────────────────────▲────────────────────────────────┘
                                 │ text/event-stream
         ┌───────────────────────┴────────────────────────────────┐
         │  Next.js /api/ai/chat  (onenexium_platform)            │
         │    - Anthropic streaming tool-use loop                 │
         │    - Self-healing build orchestration                  │
         │    - Persists project_messages + ai_generation_runs    │
         │    - Mints short-lived HS256 JWT for the AI core       │
         └───────────────────────▲────────────────────────────────┘
                                 │ https + Bearer JWT
         ┌───────────────────────┴────────────────────────────────┐
         │  AI Core FastAPI (onenexium-ai-core)                   │
         │    /workspace/tools/*  /codegen/tools/*                │
         │    /build/tools/*      /infra/tools/*                  │
         │    /deploy/tools/*     (+ /mcp/tools/* legacy alias)   │
         │    Shared asyncpg pool → Postgres                      │
         └────────────────────────────────────────────────────────┘
```

The split into five FastMCP namespaces (workspace, codegen, build, infra,
deploy) is the "microservices" boundary: today they share a process, but
`mcp_server.py` mounts each one as a standalone FastAPI sub-app so we can peel
them off into dedicated services without rewriting the client.

---

## 2. Repos and key paths

### `onenexium_platform`

| Path | Purpose |
| ---- | ------- |
| `server/db/schema.ts` | Drizzle schema: `workspaces`, `project_pages`, `build_jobs`, `ai_generation_runs`, augmented `projects` + `project_messages` |
| `drizzle/migrations/0006_ai_layer.sql` | Creates those tables + backfill for existing users |
| `server/secrets/bootstrap-runtime-env.ts` | Secrets Manager → `process.env` bootstrap, now includes AI-layer secrets |
| `shared/lib/env.ts` | Zod validation for all AI env vars |
| `server/ai/mcp-token.ts` | HS256 JWT minting (`sub`, `wid`, `pid`) |
| `server/ai/mcp-client.ts` | Typed HTTP client, namespace map (`TOOL_NAMESPACE`) |
| `server/ai/sse.ts` | `AiSseEvent` union + `createSseStream()` |
| `server/ai/context.ts` | Context assembly (project, pages, file tree, history) |
| `server/ai/prompts/system-v1.ts` | Versioned system prompts (builder + healer) |
| `server/ai/model-routing.ts` | Opus/Sonnet/Haiku tier selection + cost estimate |
| `server/ai/self-healing.ts` | Build → error-parse → retry loop |
| `server/ai/rate-limit.ts` | Redis-or-memory sliding window |
| `server/ai/langfuse.ts` | Optional, dynamic-import observability shim |
| `app/api/ai/chat/route.ts` | SSE streaming tool-use loop |
| `features/project-editor/lib/use-ai-stream.ts` | Browser SSE parser hook |
| `features/project-editor/components/EditorPreview.tsx` | Live iframe when `productionUrl` is set |
| `features/workspace/components/OnboardingFlow.tsx` | 5-step wizard incl. business details |
| `features/workspace/create-project-page.tsx` | Redirects to `/project/:id?seed=…` |

### `onenexium-ai-core`

| Path | Purpose |
| ---- | ------- |
| `src/core/auth.py` | JWT verification + project scope assertion (+ legacy bearer) |
| `src/core/db.py` | Lazy shared asyncpg pool |
| `tools/workspace/` | `create_project`, `list_files`, `get_project_context`, `get_conversation_history`, `save_project_state` |
| `tools/codegen/` | `write_file` (with opportunistic S3 sync), `read_file`, `apply_diff` |
| `tools/build/` | `trigger_build`, `get_build_status`, `get_build_errors` — CloudWatch log tail (forward pagination) + `codebuild:BatchGetBuilds` phase context (**§7.1**). |
| `tools/infra/` | `create_s3_folder`, `provision_tenant_schema`, `store_secret` |
| `tools/deploy/` | `build_docker_image`, `start_container`, `register_traefik_route`, `run_smoke_tests` |
| `mcp_server.py` | Mounts all 5 namespaces, keeps `/mcp/tools/{name}` legacy alias |

---

## 3. Secrets Manager keys (platform)

All of the following are pulled from AWS Secrets Manager at runtime by
`server/secrets/bootstrap-runtime-env.ts`. The ARNs live in the shared
`onenexium/platform` secret bundle.

Every SM key listed below is read by `bootstrap-runtime-env.ts` and mapped to
the matching `process.env` key, which is then validated by `shared/lib/env.ts`
and consumed by the AI modules.

| SM name / env var | Required? | Consumed by |
| ----------------- | --------- | ----------- |
| `ANTHROPIC_API_KEY` | **yes** | `app/api/ai/chat/route.ts`, `server/ai/context.ts` (via `@anthropic-ai/sdk`) |
| `MCP_BASE_URL` | **yes** | `server/ai/mcp-client.ts` |
| `MCP_AUTH_TOKEN` | **yes** | HS256 key — `server/ai/mcp-token.ts` (platform signer) and `src/core/auth.py` (AI core verifier). Also accepted as a static bearer for legacy callers. |
| `APPS_DOMAIN` | recommended | Hostname suffix for tenant URLs (e.g. `sites.onenexium.com`). See `server/lib/tenant-app-host.ts`. Must match the runtime Traefik host. |
| `ANTHROPIC_MODEL_OPUS` | optional | `server/ai/model-routing.ts` — override default Opus id |
| `ANTHROPIC_MODEL_SONNET` | optional | `server/ai/model-routing.ts` |
| `ANTHROPIC_MODEL_HAIKU` | optional | `server/ai/model-routing.ts` |
| `LANGFUSE_SECRET_KEY` / `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_HOST` | optional | `server/ai/langfuse.ts` — tracing no-ops until all three are set |
| `REDIS_URL` | optional | `server/ai/rate-limit.ts` — promotes limiter from memory to Redis |

Self-heal log budget (read directly in `self-healing.ts`, **not** in `shared/lib/env.ts`):

| Env var | Required? | Consumed by |
| ------- | --------- | ----------- |
| `HEALING_MAX_LOG_CHARS` | optional | `server/ai/self-healing.ts` — max characters of `rawTail` in the healing user message (default **12000**, clamped 1000–200000; invalid/empty → default). Set in Secrets Manager / host env the same way as other server vars. |
| `ANTHROPIC_HEALING_MODEL` | optional | `server/ai/self-healing.ts` — model id for the heal loop. Default: **`getModelIds().haiku`** from `server/ai/model-routing.ts` (same as `ANTHROPIC_MODEL_HAIKU` / current Haiku id). |

Verify with `grep -R "process.env.X" onenexium_platform/server onenexium_platform/app`.

**ACTION (before prod cutover)**

1. Confirm `MCP_AUTH_TOKEN` exists in Secrets Manager and is ≥32 bytes of
   high-entropy data. The *same* value must be present on the AI core host —
   the platform uses it to sign JWTs, the AI core uses it to verify.
2. Set `MCP_BASE_URL` to the public HTTPS endpoint of the AI core and verify
   the TLS cert covers that host.
3. Populate `ANTHROPIC_API_KEY` and decide whether to pin the model IDs via
   `ANTHROPIC_MODEL_*` (recommended — we want to know exactly which SKU we're
   billed for).

---

## 4. Environment on the AI core host

The AI core has **no Secrets Manager integration of its own** — it reads
directly from `os.environ`.  The operator is responsible for populating these
via systemd env-file, PM2 `ecosystem.config.js`, Docker `env_file`, or shell
export before `uvicorn` starts.  Every variable below was verified with
`grep -R "os.getenv" onenexium-ai-core`.

| Env var | Required? | Consumed by |
| ------- | --------- | ----------- |
| `DATABASE_URL` | **yes** | `src/core/db.py`, `mcp_server.py` (pool lifecycle). `sslmode=require` auto-detected for RDS. |
| `MCP_AUTH_TOKEN` | **yes** | `src/core/auth.py` (HS256 verifier + static-bearer back-compat). Must equal the platform value exactly. |
| `ANTHROPIC_API_KEY` | **yes** | `mcp_server.py` `/ai/relay` endpoint and `agent_cli.py`. |
| `AWS_REGION` | **yes** | boto3 `Session` in `tools/build/*.py`, `tools/infra/provision.py`, `tools/codegen/__init__.py`, legacy `tools/build_tools.py` / `tools/infra_tools.py`. Defaults to `ap-south-1` if unset. |
| `S3_BUCKET` | recommended | `tools/infra/provision.py`, `tools/codegen/__init__.py`, legacy `tools/infra_tools.py`. Falls back to `AWS_S3_BUCKET`, then the hardcoded `onenexium-storage-268054298224`. Set explicitly in prod so the fallback never masks a misconfig. |
| `CODEBUILD_PROJECT` | recommended | `tools/build/trigger.py`. Falls back to `onenexium-site-builder`. |
| `APPS_DOMAIN` | recommended | `tools/deploy/__init__.py` and `tools/infra_tools.py` (Traefik host). Default `sites.onenexium.com` (not `*.ai` / not `apps` unless that is what you route in DNS). |

`get_build_errors` / CloudWatch log tail (`tools/build/errors.py`):

| Env var | Default | Purpose |
| ------- | ------- | ------- |
| `BUILD_LOG_PAGE_SIZE` | `10000` | `GetLogEvents` page size (forward pagination). |
| `BUILD_LOG_TAIL_MAX_LINES` | `500` | Max log **lines** retained after scanning the full stream (ring buffer; memory-safe on huge builds). |
| `BUILD_LOG_RAW_TAIL_MAX_LINES` | `120` | How many of those lines are joined into the `rawTail` string returned to the platform. |
| `BUILD_LOG_MAX_PAGES` | `200` | Safety cap on pagination (pages × page size). |

**Why:** A single `GetLogEvents` with `startFromHead=False` can return **zero** events while the log stream is non-empty. The implementation reads **forward** from the head and keeps only the last *N* lines. `batch_get_builds` is also used to attach **failed phase** messages (`codebuild.failedPhaseContexts`) so healing still works if logs are missing or unhelpful.

Optional CLI-only variables consumed by `agent_cli.py` — not needed for the
FastAPI server itself:

| Env var | Purpose |
| ------- | ------- |
| `ANTHROPIC_RELAY_URL` / `ANTHROPIC_RELAY_TIMEOUT_SEC` / `ANTHROPIC_RELAY_MAX_RETRIES` | Route CLI calls through the platform's `/ai/relay` |
| `ANTHROPIC_MODEL` / `AGENT_MAX_TOKENS` / `AGENT_MAX_CONTINUATION_NUDGES` | CLI model config |
| `HTTPS_PROXY` / `HTTP_PROXY` / `ALL_PROXY` | Outbound proxy for the CLI |

---

## 5. Database migration — `0006_ai_layer`

Applied via `pnpm db:migrate:sm` (which wraps `scripts/drizzle-with-sm.sh`).
Creates:

- `workspaces` (owner_user_id, name, industry, description, brand_color,
  font_style, logo_asset_key) — one row per business account.
- `project_pages` — AI-generated page metadata, FK → `projects`.
- `build_jobs` — every `trigger_build` attempt (status, log url, errors jsonb,
  healing_attempt counter).
- `ai_generation_runs` — observability row per `/api/ai/chat` turn (input
  tokens, output tokens, cost cents, status, duration ms, system prompt hash,
  tool call summary).

Augments:

- `projects`: `workspace_id`, `tenant_id`, `subdomain`, `production_url`,
  expanded `status` enum (`draft | building | failed | live | archived`).
- `project_messages`: `metadata jsonb`, `token_count int`.

Backfill populates a workspace row for every existing user and assigns all
orphaned projects to it, so the new FK (`projects.workspace_id`) is safe to
enforce.

**ACTION**: run `pnpm db:migrate:sm` in prod, then verify with

```sql
select count(*) from workspaces;
select count(*) from projects where workspace_id is null;  -- must be 0
```

---

## 6. JWT contract between platform and AI core

The platform mints a short-lived HS256 JWT per request
(`server/ai/mcp-token.ts`). Claims:

```jsonc
{
  "sub": "<user_id>",
  "wid": "<workspace_id | null>",
  "pid": "<project_id>",
  "iat": 1712345678,
  "exp": 1712345738 // iat + 60s
}
```

`src/core/auth.py` verifies the signature, enforces `exp`, extracts the scope
into `request.state.scope`, and `assert_project_scope()` ensures the tool
arguments' `project_id` matches the token's `pid`. A request that omits the
JWT but carries `Authorization: Bearer $MCP_AUTH_TOKEN` is accepted as
`Scope(legacy=True)` for backward compatibility.

**ACTION**: once all platform deploys are on the new client, remove
`MCP_AUTH_TOKEN` from both ends to eliminate the legacy path.

---

## 7. Streaming and self-healing flow

1. Browser `POST /api/ai/chat { projectId, message }`.
2. Route authenticates, rate-limits (`chat` bucket), inserts the user
   `project_messages` row, and opens an SSE stream.
3. `assembleContext` pulls project + workspace + page list + summarised
   history via the `workspace` namespace, builds `system-v1` prompt.
4. `selectTier` picks a model (opus for first turn, haiku for tiny edits,
   sonnet default).
5. Anthropic stream → on each `tool_use` block, `callToolByName` routes to the
   right AI core namespace and streams `tool_start` / `tool_result` events.
6. If the model calls `trigger_build`, `server/ai/self-healing.ts` **polls**
   `get_build_status` (10s) until a terminal state. On **failure** it calls
   `get_build_errors` (see §7.1), then runs a **dedicated healing session** with
   `ANTHROPIC_HEALING_MODEL` (default **Haiku**), using only `list_files`,
   `read_file`, `write_file`, and `apply_diff` via the MCP. It **syncs** sources
   (`sync_project_to_aws`) and **re-triggers** CodeBuild, up to **3** build
   attempts total (`MAX_BUILD_ATTEMPTS`). Inner tool rounds per heal: **6**
   (`HEAL_INNER_MAX_ROUNDS`).
7. On a **succeeded** build, the platform **starts the container** and runs
   **HTTPS smoke tests**; then `register_traefik_route` / resolved URL yields a
   `liveUrl`, which is emitted as SSE and persisted.
8. `ai_generation_runs` row is updated with tokens, cost cents, status, and
   tool-call summary.

### 7.1 CodeBuild failures — `get_build_errors`

**Server:** `onenexium-ai-core/tools/build/errors.py` (mounted at
`POST /build/tools/get_build_errors`).

**Input:** `job_id` — same value as `trigger_build` returns
(`onenexium-site-builder:<uuid>`).

**Behavior:**

1. **`codebuild:BatchGetBuilds`** for that id — used for:
   - **Log location:** `logs.groupName` + `logs.streamName` for CloudWatch.
   - **Structured summary:** `codebuild` in the response includes `buildStatus`,
     `currentPhase`, and **`failedPhaseContexts`**: for each failed/faulted phase,
     the CodeBuild `contexts[]` `statusCode` and `message` (e.g. docker
     `COMMAND_EXECUTION_ERROR` text). This is the **authoritative** API-side
     failure when CloudWatch is empty or late.
2. **CloudWatch:** reads the full stream in **forward** pages, keeps the **last
   N** lines in a fixed-size buffer, parses TypeScript / Next / webpack-style
   lines into `errors[]`. If **no** regex match but phase contexts exist, **synthetic**
   `errors` entries (e.g. `file: "codebuild"`) are added so the healer is never
   empty when AWS reported a failed phase.
3. **Response JSON** (backward compatible; extra fields are additive):

| Field | Meaning |
| ----- | ------- |
| `jobId` | Build id. |
| `errors` | Structured rows `{ file, line, column, code, message, excerpt? }[]`. |
| `rawTail` | Newline-joined last **up to** `BUILD_LOG_RAW_TAIL_MAX_LINES` lines of the tail buffer. |
| `codebuild` | Object with API summary; includes `failedPhaseContexts` when present. |
| `logMeta` | e.g. `fetch`, `eventCount`, `tailLineCount`, `pagesRead` — for debugging. |

**Platform:** `server/ai/self-healing.ts` puts **`codebuild`** (JSON) and
**structured `errors`**, then **`rawTail`** (truncated to
`HEALING_MAX_LOG_CHARS`, default 12000) into the **healing** user message. Failed
`BuildVerdict` can include `lastErrors.codebuild` and `lastErrors.logMeta` for
UI/diagnostics.

---

## 8. Outstanding infrastructure actions

These are **not** performed by the code in this PR — they're tracked here so
ops can plan the cutover:

1. **AI core hostname + TLS** — ACM cert + Traefik router for
   `ai-core.onenexium.com` → EC2 target group.
2. **Security group** — restrict ingress on the AI core to the platform ALB /
   Next.js runtime SG on port 443.
3. **CodeBuild + IAM (AI core host)** — `trigger_build` calls `codebuild:StartBuild` using the **AI core** runtime credentials (e.g. EC2 instance role). That role must allow `codebuild:StartBuild` (and, for `get_build_status` / `get_build_errors`, `codebuild:BatchGetBuilds` and log read) on the project in `CODEBUILD_PROJECT` (default `onenexium-site-builder`). The instance role **cannot** attach policies to itself — use an **IAM admin** to apply the committed policy **`docs/iam-codebuild-platform-policy.json`** (see **`scripts/attach-codebuild-iam-policy.sh`**, or `aws iam put-role-policy` with that file). The CodeBuild project’s **build** role also needs the usual S3/ECR permissions for the build: `s3:GetObject` on `${S3_BUCKET}/user-projects/*` and ECR push/pull for the image registry.
4. **ECR registry** — one repo per tenant is optional; the current default is
   a shared `onenexium/tenant-apps` repo with `${tenantId}-${projectId}` tags.
5. **Traefik dynamic config** — `register_traefik_route` writes to the shared
   file provider bind mount; confirm the runtime host watches the same file.
6. **Redis (optional)** — provision a single-node ElastiCache instance in the
   same VPC if we want distributed rate limiting; otherwise the in-memory
   limiter is per-process and fine for a single PM2 instance.
7. **Langfuse (optional)** — either self-hosted or Cloud. Not wired into
   alerting yet.

---

## 9. Local verification checklist

```bash
# Platform
pnpm typecheck                                  # tsc --noEmit, 0 errors
./node_modules/.bin/tsx --test \
  server/ai/__tests__/model-routing.test.ts     # 5/5 pass
pnpm lint                                       # only pre-existing warnings

# AI core
cd ../onenexium-ai-core
python3 -c "import mcp_server; print(mcp_server.app)"  # mounts 5 namespaces
# `get_build_errors` — unit tests + live AWS (BatchGetBuilds + CloudWatch); use SKIP_AWS=1 for CI without creds
python3 scripts/verify_get_build_errors.py

# Platform — full self-heal E2E (broken `app/page.tsx` → failed CodeBuild → heal → green build + deploy)
# From `onenexium_platform`: `npm run test:e2e:self-heal` (needs seed user, ANTHROPIC_API_KEY, MCP_*, AWS)

# Round-trip (requires envs + running AI core)
curl -N -H "Content-Type: application/json" \
  -H "Cookie: next-auth.session-token=…" \
  -d '{"projectId":"…","message":"hello"}' \
  https://app.onenexium.com/api/ai/chat
```

A healthy response is a `text/event-stream` that starts with a `text` event,
includes one or more `tool_start`/`tool_complete` pairs, and terminates with
`{"type":"done","runId":"..."}`.

### Known gotchas learned from the live audit

1. **AI core must read `MCP_AUTH_TOKEN` per request, not at import time.**
   `mcp_server.py` calls `load_dotenv()` *after* importing `src.core.auth`, so
   capturing the secret at module top-level silently falls back to the dev
   default and rejects every real JWT. `auth.py` now resolves the secret via
   `_current_secret()` on each call (also enables rotation without restart).
2. **Route declaration order matters.** FastAPI resolves routes in declaration
   order, so the legacy `/mcp/tools/{tool_name}` alias must be declared
   *before* the generic `/{namespace}/tools/{tool_name}` handler — otherwise
   the generic handler captures `namespace="mcp"` and returns a spurious 404.
3. **`.env` and Secrets Manager must agree on `MCP_AUTH_TOKEN`.** The platform
   bootstraps the token from Secrets Manager; the AI core reads it from its
   `.env` file. If these diverge, every platform → AI-core JWT fails signature
   verification. Keep them in lockstep (treat SM as the source of truth and
   sync `.env` whenever the secret rotates).
4. **Do not use a single `GetLogEvents` “tail” call with `startFromHead=False`**
   without a follow-up: CloudWatch can return **no events** on the first
   request even when the stream has content. The implementation in
   `tools/build/errors.py` avoids this (forward pagination + last-*N* lines);
   if you reimplement, read the [AWS
   `GetLogEvents`](https://docs.aws.amazon.com/AmazonCloudWatchLogs/latest/APIReference/API_GetLogEvents.html)
   pagination semantics.
5. **ALB and edge timeouts vs `/api/ai/chat` (SSE).** The browser hits **Cloudflare → ALB** before Node. **ALB** `idle_timeout` was raised **60 → 300s** on `onenexium-alb` (2026-04-25). **Cloudflare** `proxy_read_timeout` is **~100s** and **not** API-editable on non-Enterprise for this zone — **`runAgentTurn`** emits **`{ type: "ping" }`** on **`SSE_IDLE_HEARTBEAT_MS`** via **`server/ai/sse-heartbeat.ts`**. See **[`docs/AWS_INFRASTRUCTURE.md` §6.1–6.2](AWS_INFRASTRUCTURE.md#61-idle-timeout--alb-sse-and-cloudflare-required-for-long-ai-chat)**.

---

## 10. Rollback plan

- Every migration in `0006_ai_layer` is additive. Reverting code without
  reverting the schema is safe — old queries will simply ignore the new
  columns/tables.
- The `/mcp/tools/{name}` legacy alias is still mounted on the AI core, so a
  fallback deploy of the platform that uses the old endpoint contract will
  continue to work.
- To disable the AI layer entirely, unset `MCP_BASE_URL` in Secrets Manager
  and restart PM2 — `/api/ai/chat` will short-circuit with a 503 and the UI
  falls back to a disabled composer.
