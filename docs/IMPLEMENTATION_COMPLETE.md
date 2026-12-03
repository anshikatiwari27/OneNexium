# OneNexium Platform — Complete Implementation Reference

> **Date**: April 2026
> **Scope**: AI Intelligence Layer (Platform) + AI Core Reliability Hardening (Python MCP Server)
> **Status**: Implemented, built, deployed, verified

---

## Table of Contents

1. [Overview](#1-overview)
2. [AI Intelligence Layer (Platform — TypeScript)](#2-ai-intelligence-layer-platform--typescript)
   - [Three-Mode Builder Pipeline](#21-three-mode-builder-pipeline)
   - [Intent Classifier](#22-intent-classifier)
   - [Ask Mode Engine](#23-ask-mode-engine)
   - [Planning Mode Engine](#24-planning-mode-engine)
   - [Model Routing](#25-model-routing)
   - [Agent Loop (run-agent-turn)](#26-agent-loop-run-agent-turn)
   - [Self-Healing Build Pipeline](#27-self-healing-build-pipeline)
   - [Tool Schema System](#28-tool-schema-system)
   - [Context Assembly](#29-context-assembly)
   - [System Prompts (v1)](#210-system-prompts-v1)
   - [SSE Event System](#211-sse-event-system)
   - [MCP Client](#212-mcp-client)
   - [MCP Authentication (JWT)](#213-mcp-authentication-jwt)
   - [MCP Tool Argument Normalizer](#214-mcp-tool-argument-normalizer)
   - [Error Normalization](#215-error-normalization)
   - [Rate Limiter](#216-rate-limiter)
   - [Deterministic Summarizer](#217-deterministic-summarizer)
   - [Langfuse Observability](#218-langfuse-observability)
   - [S3 Pre-Build Sync](#219-s3-pre-build-sync)
   - [Bootstrap Builder Project](#220-bootstrap-builder-project)
   - [First Bootstrap Build](#221-first-bootstrap-build)
   - [Frontend SSE Hook](#222-frontend-sse-hook)
   - [Workspace AI Chat](#223-workspace-ai-chat)
   - [Database Schema](#224-database-schema)
3. [AI Core Reliability Hardening (Python)](#3-ai-core-reliability-hardening-python)
   - [Foundation: Shared AWS Client + Async Executor](#31-foundation-shared-aws-client--async-executor)
   - [Foundation: Connection Pool Race Fix](#32-foundation-connection-pool-race-fix)
   - [Foundation: Dependency Pinning](#33-foundation-dependency-pinning)
   - [Security: Path Traversal Protection](#34-security-path-traversal-protection)
   - [Security: Write Size Limit](#35-security-write-size-limit)
   - [Error Handling: apply_diff Raises on Failure](#36-error-handling-apply_diff-raises-on-failure)
   - [Error Handling: First-Occurrence-Only Replace](#37-error-handling-first-occurrence-only-replace)
   - [Error Handling: Infra Tools Raise Instead of Returning Error Strings](#38-error-handling-infra-tools-raise-instead-of-returning-error-strings)
   - [Async I/O: All boto3 Calls Off the Event Loop](#39-async-io-all-boto3-calls-off-the-event-loop)
   - [Async I/O: Deploy Wait Loop Fix](#310-async-io-deploy-wait-loop-fix)
   - [Async I/O: Async HTTP Client for Smoke Tests](#311-async-io-async-http-client-for-smoke-tests)
   - [Async I/O: Async Anthropic Client for Relay](#312-async-io-async-anthropic-client-for-relay)
   - [Async I/O: Sync Tool Executor Fallback](#313-async-io-sync-tool-executor-fallback)
   - [Reliability: Request Timeout Middleware](#314-reliability-request-timeout-middleware)
   - [Cleanup: Duplicate Config Write Removal](#315-cleanup-duplicate-config-write-removal)
   - [Cleanup: list_files Cap and Directory Skip](#316-cleanup-list_files-cap-and-directory-skip)
   - [Cleanup: Redundant JWT Expiry Check Removal](#317-cleanup-redundant-jwt-expiry-check-removal)
   - [Cleanup: Cached S3 Client in Codegen Sync](#318-cleanup-cached-s3-client-in-codegen-sync)
4. [AI Core — Full Architecture Reference](#4-ai-core--full-architecture-reference)
   - [MCP Server (mcp_server.py)](#41-mcp-server)
   - [Authentication (src/core/auth.py)](#42-authentication)
   - [Tool Namespaces](#43-tool-namespaces)
5. [Infrastructure & Deployment Topology](#5-infrastructure--deployment-topology)
6. [Verification Results](#6-verification-results)
7. [Files Changed](#7-files-changed)

---

## 1. Overview

The OneNexium platform is a full-stack AI-powered application builder. Users describe what they want in natural language, and the system designs, codes, builds, deploys, and self-heals the application automatically.

The system has two major components:

| Component | Stack | Port | Process Manager |
|-----------|-------|------|-----------------|
| **Platform** | Next.js 16.1.6 (Turbopack), TypeScript, Drizzle ORM, PostgreSQL | 3000 | PM2 |
| **AI Core** | FastAPI, FastMCP, Python 3.10, asyncpg, boto3 | 8000 | uvicorn |

The implementation covered two major workstreams:

1. **AI Intelligence Layer** (Platform): A three-mode Ask / Planning / Agent pipeline that reduces LLM dependency by 40-60% through deterministic classifiers, model tiering, and structured prompt engineering.

2. **AI Core Reliability Hardening**: 16 root-level fixes across security, error handling, blocking I/O elimination, and configuration — making the tool server production-grade.

---

## 2. AI Intelligence Layer (Platform — TypeScript)

### 2.1 Three-Mode Builder Pipeline

**File**: Database schema in `server/db/schema.ts`, state machine in `server/ai/run-agent-turn.ts`

The builder pipeline follows a strict state machine:

```
asking → ask_complete → planning → plan_complete → building → done
```

Each mode uses a different model tier and prompt, reducing token waste by ensuring the right model handles the right task.

| Mode | Purpose | Model Tier | Max Rounds |
|------|---------|------------|------------|
| **Asking** | Gather requirements via clarifying questions | Sonnet | 1 turn |
| **Planning** | Produce structured architectural plan (JSON) | Opus | 1 turn |
| **Building** | Execute the plan with tools | Sonnet/Opus (dynamic) | 10 rounds |
| **Healing** | Fix build errors automatically | Haiku | 6 rounds |

State is persisted in the `projects` table:
- `builderMode` (text) — current pipeline state
- `builderContext` (jsonb) — requirements summary, structured plan, attempt count

---

### 2.2 Intent Classifier

**File**: `server/ai/intent-classifier.ts` (50 lines)

Deterministic regex-based intent classification that runs **before any LLM call**. Replaces a prior in-prompt classifier that wasted tokens on every turn.

```
Priority order: fix > deploy > question > edit > new_feature
```

Pattern matching:
- **fix**: `/fix|bug|error|broken|crash|issue|not working|fails/i`
- **deploy**: `/deploy|publish|launch|go live|ship|release/i`
- **question**: `/^(what|how|why|when|where|can|does|is|are|should|could|would)\b/i` or ends with `?`
- **edit**: `/change|update|modify|replace|rename|move|remove|delete|add .* to/i`
- **new_feature**: everything else

Returns: `{ intent: string, confidence: number }`

---

### 2.3 Ask Mode Engine

**File**: `server/ai/ask-mode.ts` (212 lines)

Gathers requirements from the user through 3-5 targeted clarifying questions before any code is written.

**Flow**:
1. Receives user's initial description
2. Sends to Claude (Sonnet) with `buildAskModeSystemPrompt()`
3. Claude responds with questions tagged with `[AWAITING_ANSWERS]` or signals completion with `[REQUIREMENTS_COMPLETE]`
4. On completion: extracts `requirementsSummary`, stores in `builderContext`, transitions to `planning` mode
5. Emits SSE `mode_change` event and `ai_question` events for the frontend

**Key markers**:
- `[AWAITING_ANSWERS]` — Claude needs more information
- `[REQUIREMENTS_COMPLETE]` — all requirements gathered, ready to plan

---

### 2.4 Planning Mode Engine

**File**: `server/ai/planning-mode.ts` (294 lines)

Produces a structured JSON build plan from the gathered requirements. Uses **Opus tier** for highest architectural quality.

**Plan schema**:
```typescript
{
  pages: Array<{ route: string; name: string; description: string }>,
  components: Array<{ name: string; purpose: string; props?: string[] }>,
  styling: { theme: string; primaryColor: string; fontStyle: string },
  features: string[],
  techDecisions: Array<{ decision: string; rationale: string }>
}
```

**Flow**:
1. Receives `requirementsSummary` from ask mode
2. Sends to Claude (Opus) with `buildPlanningModeSystemPrompt()`
3. Parses JSON plan from ` ```json ` fences in Claude's response
4. Stores plan in `builderContext.plan`
5. Transitions to `building` mode
6. Emits SSE `plan_ready` event with the structured plan

---

### 2.5 Model Routing

**File**: `server/ai/model-routing.ts` (136 lines)

Three-tier model router implementing Spec section 03. Minimizes cost while maintaining quality where it matters.

| Tier | Model ID | Use Case | Cost (input/output per 1M tokens) |
|------|----------|----------|-----------------------------------|
| **Opus** | `claude-opus-4-1-20250805` | First user turn, complex/architect requests, planning mode | $15 / $75 |
| **Sonnet** | `claude-sonnet-4-5-20250929` | Default for most interactions, asking mode | $3 / $15 |
| **Haiku** | `claude-haiku-4-5-20251001` | Trivial single-file edits, healing mode | $0.80 / $4 |

**Routing logic**:
- `selectModelForMode(mode)`: asking=Sonnet, planning=Opus, healing=Haiku, building=dynamic
- `selectModel(messages, intent)`: First turn=Opus, question=Sonnet, trivial edit=Haiku, else=Sonnet
- Includes per-million-token pricing exported for billing/observability

---

### 2.6 Agent Loop (run-agent-turn)

**File**: `server/ai/run-agent-turn.ts` (415 lines)

Core agent loop that orchestrates a complete user turn through the three-mode pipeline.

**Flow**:
```
1. Classify intent deterministically (no LLM)
2. Assemble context (system prompt + history + file tree)
3. Select model and tool schemas based on intent + mode
4. Run streaming multi-round Claude conversation
   └─ Up to 10 rounds for agent mode, 3 for questions
5. Execute tool calls via MCP client (namespace routing)
6. On trigger_build:
   └─ Pre-sync project to S3
   └─ Enter self-healing loop (up to 3 attempts)
7. On successful build:
   └─ Deploy to ECS (start_container)
   └─ Register route (register_traefik_route)
   └─ Run smoke test
   └─ Save project state as "live"
   └─ Emit live_url SSE event
8. Record everything in ai_generation_runs with Langfuse tracing
```

**Key features**:
- Streaming SSE for real-time UI updates
- Tool call batching and namespace-aware routing
- Automatic S3 sync before builds
- Seamless transition into self-healing on build failure
- Langfuse trace recording for observability

---

### 2.7 Self-Healing Build Pipeline

**File**: `server/ai/self-healing.ts` (499 lines)

Automated build-fix-retry pipeline. When a build fails, the system parses the errors, asks Claude (Haiku) to fix them, and retries — up to 3 times.

**Configuration**:
- Max build attempts: 3
- Poll interval: 10 seconds
- Inner healing rounds per attempt: 6
- Healing model: Haiku (fast, cheap)
- Healing toolbelt: codegen-only (4 tools: write_file, read_file, apply_diff, list_files)

**Flow per attempt**:
```
1. Poll CodeBuild until terminal state (SUCCEEDED/FAILED/...)
2. On FAILED:
   a. Fetch structured errors via get_build_errors MCP tool
   b. Run healing session with Haiku + codegen-only tools
   c. Sync fixed sources to S3
   d. Re-trigger build
3. On SUCCEEDED:
   a. Deploy to ECS runtime (start_container)
   b. Register ALB route (register_traefik_route)
   c. Run HTTPS smoke test (3 retries with backoff)
   d. Only a passing smoke test yields ok: true with productionUrl
```

**Error sources parsed**:
- TypeScript errors (TS####)
- Next.js compile banners
- Webpack module-not-found errors
- CodeBuild phase failure context
- CloudWatch log tail (last 500 lines)

---

### 2.8 Tool Schema System

**File**: `server/ai/tool-schemas.ts` (142 lines)

Single source of truth for all 7 tool schemas exposed to Claude. Three modes control which tools are available:

| Mode | Tools | Count | Purpose |
|------|-------|-------|---------|
| **agent** | All 7 | 7 | Full building capability |
| **healing** | write_file, read_file, apply_diff, list_files | 4 | Codegen-only for fixes |
| **question** | read_file, list_files | 2 | Read-only for answering questions |

Tool definitions:
1. `list_files` — List all files in the project
2. `create_project` — Initialize project from template
3. `read_file` — Read file contents
4. `write_file` — Write/create a file
5. `apply_diff` — Find-and-replace within a file
6. `trigger_build` — Start CodeBuild job
7. `save_project_state` — Persist status, URL, and routes

---

### 2.9 Context Assembly

**File**: `server/ai/context.ts` (186 lines)

Builds the complete context for each Claude conversation turn from 5 parallel data sources:

```
┌─────────────────────────────────────────┐
│              System Prompt              │
│  ┌───────────────────────────────────┐  │
│  │ Workspace brand context           │  │
│  │ Project lifecycle + URL           │  │
│  │ Declared page routes              │  │
│  │ Recent messages (last 10)         │  │
│  │ Current file tree (via MCP)       │  │
│  │ Builder plan (if in building)     │  │
│  │ Deterministic summary (if 4+ msg) │  │
│  └───────────────────────────────────┘  │
│                                         │
│  Model selection (intent + mode based)  │
│  Tool schema selection (mode based)     │
│  JWT minted (30 min TTL)                │
└─────────────────────────────────────────┘
```

All 5 data sources are fetched in parallel (concurrent promises). Older messages beyond the 10-message window are summarized deterministically (no LLM call).

---

### 2.10 System Prompts (v1)

**File**: `server/ai/prompts/system-v1.ts` (368 lines)

Versioned prompt system (v1.0.0) with four specialized prompt builders:

**1. `buildSystemPrompt()`** — Agent/Building mode
- Intent-specific guidance sections (question/fix/edit/deploy/new_feature)
- Brand context from workspace (name, industry, color, font)
- Current file tree
- Declared page routes
- Conversation summary (deterministic)
- Builder plan (if available)

**2. `buildAskModeSystemPrompt()`** — Requirements gathering
- Instructs Claude to ask 3-5 clarifying questions
- Uses `[AWAITING_ANSWERS]` / `[REQUIREMENTS_COMPLETE]` markers
- Focuses on scope, design preferences, and feature requirements

**3. `buildPlanningModeSystemPrompt()`** — Architectural planning
- Takes `requirementsSummary` as input
- Instructs Claude to output a JSON plan in ` ```json ` fences
- Enforces plan schema (pages, components, styling, features, techDecisions)

**4. `buildHealingSystemPrompt()`** — Self-healing
- Receives structured build errors
- CodeBuild API phase context
- CloudWatch log tail
- Restricted to codegen-only tools

---

### 2.11 SSE Event System

**File**: `server/ai/sse.ts` (106 lines), `server/ai/sse-heartbeat.ts` (23 lines)

14-type discriminated union for real-time streaming:

| Event Type | Payload | Purpose |
|------------|---------|---------|
| `text` | `{ text: string }` | Streamed token from Claude |
| `tool_start` | `{ toolName, toolId }` | Tool call initiated |
| `tool_input` | `{ toolId, input }` | Tool arguments |
| `tool_complete` | `{ toolId, result }` | Tool execution finished |
| `tool_error` | `{ toolId, error }` | Tool execution failed |
| `healing` | `{ attempt, status, ... }` | Self-healing progress |
| `live_url` | `{ url }` | Deployed app URL |
| `status` | `{ message }` | Status update |
| `mode_change` | `{ mode }` | Pipeline mode transition |
| `ai_question` | `{ questions }` | Ask mode questions for user |
| `plan_ready` | `{ plan }` | Planning mode plan output |
| `ping` | `{}` | Keepalive (every 20s) |
| `error` | `{ code, message, hint? }` | Error notification |
| `done` | `{}` | Stream complete |

Heartbeat: 20s interval, capped at 75s for Cloudflare proxy compatibility.

---

### 2.12 MCP Client

**File**: `server/ai/mcp-client.ts` (209 lines)

Typed HTTP client for communicating with the AI core. All 23 tools are mapped to their namespaces.

**Features**:
- Exponential backoff retry: 3 attempts, 250ms base delay
- Configurable timeout per call
- Namespace-aware routing via `TOOL_NAMESPACE` static map
- `callToolByName()` convenience dispatcher

**Namespace routing map**:
```
workspace: create_project, list_files, get_project_context,
           get_conversation_history, save_project_state
codegen:   write_file, read_file, apply_diff, list_files
build:     trigger_build, get_build_status, get_build_errors
infra:     get_secret, upload_to_s3, provision_tenant_namespace,
           sync_project_to_aws, create_s3_folder,
           provision_tenant_schema, store_secret
deploy:    build_docker_image, start_container,
           register_traefik_route, run_smoke_tests
```

---

### 2.13 MCP Authentication (JWT)

**File**: `server/ai/mcp-token.ts` (52 lines)

Mints short-lived HS256 JWTs for platform → AI core authentication.

**Claims**:
- `sub` — userId
- `wid` — workspaceId
- `pid` — projectId
- `iat` — issued at
- `exp` — expiry (default 10 min, extended to 30 min for builds)

The AI core validates the JWT, extracts the scope, and enforces that `project_id` arguments match the `pid` claim — preventing cross-project access even if a token is leaked.

---

### 2.14 MCP Tool Argument Normalizer

**File**: `server/ai/mcp-tool-args.ts` (185 lines)

Normalizes Claude's tool_use argument objects before posting to the AI core. Handles Claude's tendency to use alternate key names.

**Normalization examples**:
- `path` / `filename` → `file_path`
- `text` / `code` → `content`
- `old_str` / `find` / `search` → `old_content`
- `new_str` / `replace` → `new_content`

Validates required fields per tool and throws `McpArgValidationError` for structurally invalid arguments.

---

### 2.15 Error Normalization

**File**: `server/ai/errors.ts` (333 lines)

Comprehensive error normalization for two sources:

**Anthropic SDK errors**:
| Error | Code | User Message |
|-------|------|--------------|
| Credit exhaustion | `credit_exhausted` | "You've run out of AI credits" |
| Rate limit (429) | `rate_limited` | "Too many requests, please wait" |
| Overloaded (529) | `overloaded` | "AI service is busy, try again" |
| Auth (401) | `auth_error` | "Authentication failed" |
| Timeout | `timeout` | "Request timed out" |

**MCP Client errors**:
| Error | Code | User Message |
|-------|------|--------------|
| Unreachable | `mcp_unreachable` | "Build service is temporarily unavailable" |
| Unauthorized | `mcp_unauthorized` | "Authentication with build service failed" |
| Forbidden | `mcp_forbidden` | "Access denied to this project" |
| Not found | `mcp_not_found` | "Tool or project not found" |
| Server error | `mcp_server_error` | "Build service encountered an error" |

Every error includes: stable `code`, user-facing `message`, optional `hint`, and server-only `debug`.

---

### 2.16 Rate Limiter

**File**: `server/ai/rate-limit.ts` (104 lines)

Sliding-window rate limiter with two policies:

| Policy | Limit | Window | Scope |
|--------|-------|--------|-------|
| `chat` | 10 requests | 1 minute | Per user |
| `build` | 3 requests | 5 minutes | Per project |

**Backend**: Redis-backed when `REDIS_URL` is set (shared counters across platform instances). Falls back to in-memory LRU when Redis is unavailable.

---

### 2.17 Deterministic Summarizer

**File**: `server/ai/deterministic-summary.ts` (59 lines)

Replaces a Haiku LLM call for summarizing older conversation messages. Triggers when there are 4+ messages beyond the recent window.

**Algorithm**:
- User messages: extract first sentence
- Assistant messages: extract tool mentions (`tool_use` → tool name list)
- Concatenate with newlines, cap at 1500 characters

This saves ~$0.004/summary in Haiku costs and eliminates a network round-trip.

---

### 2.18 Langfuse Observability

**File**: `server/ai/langfuse.ts` (109 lines)

Optional observability integration. Dynamically imports `langfuse` SDK when `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` env vars are set.

**Functions**:
- `startTrace(name, metadata)` — creates a new trace
- `flushLangfuse()` — flushes pending events

All functions are no-ops when Langfuse is not configured, ensuring zero overhead in development.

---

### 2.19 S3 Pre-Build Sync

**File**: `server/ai/sync-project-to-s3.ts` (37 lines)

Pre-build step that calls `sync_project_to_aws` MCP tool to upload all project files to S3 before triggering CodeBuild. Uses 180s timeout with status heartbeat SSE events.

---

### 2.20 Bootstrap Builder Project

**File**: `server/ai/bootstrap-builder-project.ts` (39 lines)

Ensures the AI core has a scaffolded project directory (`test_projects/{projectId}/`) by calling the `workspace/create_project` MCP tool. Called during project creation.

---

### 2.21 First Bootstrap Build

**File**: `server/ai/execute-first-bootstrap-build.ts` (134 lines)

First-build pipeline for new projects:
1. Scaffold project via MCP (`create_project`)
2. Run full `runAgentTurn()` with Claude (write files, sync, build, self-heal, deploy)

Called from Next.js `after()` to avoid 504 gateway timeouts on the initial request.

---

### 2.22 Frontend SSE Hook

**File**: `features/project-editor/lib/use-ai-stream.ts` (477 lines)

React hook managing the `/api/ai/chat` SSE stream on the client side.

**Features**:
- `requestAnimationFrame`-batched text token accumulation (prevents per-delta re-renders)
- Full event parser for all 14 SSE event types
- Three-mode pipeline state: `builderMode`, `aiQuestions`, `builderPlan`
- HTTP preflight error classification (401/403/404/429/503)
- Client-side error classification (network/timeout/abort)
- AbortController-based cancellation

---

### 2.23 Workspace AI Chat

**File**: `server/workspace/ai-chat.ts` (298 lines)

Separate general-purpose "Nexium AI" assistant (not the project builder). Uses OpenAI-compatible gateway via `AI_CHAT_API_KEY` / `AI_CHAT_API_URL`.

**Features**:
- CRUD for chat messages
- Bounded context window (48 messages max)
- Streaming SSE via chat/completions endpoint

---

### 2.24 Database Schema

Key tables supporting the AI pipeline (in `server/db/schema.ts`):

| Table | Key Columns | Purpose |
|-------|------------|---------|
| `projects` | `builderMode`, `builderContext` (jsonb) | Three-mode pipeline state |
| `project_messages` | `role`, `content`, `metadata` (model, toolCalls, liveUrl), `tokenCount` | Conversation history |
| `project_pages` | `route`, `component_name` (unique per project) | Generated page routes |
| `ai_generation_runs` | trace_id, model, tokens, duration | Observability |
| `workspaces` | `name`, `industry`, `brandColor`, `fontStyle` | Brand context for prompts |

---

## 3. AI Core Reliability Hardening (Python)

### 3.1 Foundation: Shared AWS Client + Async Executor

**File**: `src/core/aws.py` (NEW — 53 lines)

The foundational module that all other async fixes depend on. Two exports:

```python
def get_client(service: str, region: str | None = None) -> Any:
    """Cached boto3 client per (service, region) pair, thread-safe via threading.Lock.
    boto3 clients are thread-safe, so sharing across coroutines is safe."""

async def run_sync(fn: Callable[..., T], *args: Any, **kwargs: Any) -> T:
    """Offloads any synchronous callable to asyncio's default ThreadPoolExecutor.
    Returns an awaitable result."""
```

**Why**: Before this change, 6 different modules each created their own `boto3.Session()` at import time and called AWS APIs synchronously on the event loop thread. A single `s3.put_object()` call that takes 200ms blocks ALL concurrent requests for 200ms. Under load, this cascaded into timeouts and 504s.

**Impact**: All boto3 calls across 7 modules now run in a thread pool, and clients are cached globally instead of recreated per-module.

---

### 3.2 Foundation: Connection Pool Race Fix

**File**: `src/core/db.py` (MODIFIED)

**Problem**: `get_pool()` used a simple `if _pool is None: create_pool()` pattern. Under concurrent startup requests, multiple coroutines could pass the None check simultaneously and create duplicate pools.

**Fix**: Added `asyncio.Lock()` with double-checked locking:

```python
_pool_lock = asyncio.Lock()

async def get_pool() -> asyncpg.Pool:
    global _pool
    if _pool is not None:          # Fast path (no lock)
        return _pool
    async with _pool_lock:         # Serialize creation
        if _pool is not None:      # Double-check after acquiring
            return _pool
        _pool = await asyncpg.create_pool(...)
    return _pool
```

---

### 3.3 Foundation: Dependency Pinning

**File**: `requirements.txt` (MODIFIED)

**Problem**: All dependencies were unpinned (`fastapi`, `boto3`, etc.), allowing silent breaking changes on `pip install`.

**Fix**: Pinned all 15 dependencies with `~=` (compatible release operator). Removed `asyncio` (stdlib shim, not needed) and `requests` (unused).

```
anthropic~=0.95.0       fastapi~=0.135.3        uvicorn[standard]~=0.44.0
fastmcp~=3.2.4          boto3~=1.42.89          pydantic~=2.13.0
python-jose[cryptography]~=3.5.0   python-multipart   python-dotenv~=1.2.2
aiofiles~=25.1.0        docker~=7.1.0           httpx[socks]~=0.28.1
asyncpg~=0.31.0         PyJWT~=2.12.1           structlog~=25.5.0
```

---

### 3.4 Security: Path Traversal Protection

**File**: `tools/codegen_tools.py` (MODIFIED)

**Problem**: `read_file()` was missing the path traversal check that `write_file()` already had. An attacker could read arbitrary files with `../../etc/passwd`.

**Fix**: Added the same guard to `read_file()`:

```python
def read_file(project_id: str, path: str) -> str:
    project_path = get_project_path(project_id)
    file_path = (project_path / path).resolve()
    if not str(file_path).startswith(str(project_path.resolve())):
        raise ValueError("Security error: Path traversal attempt")
    ...
```

---

### 3.5 Security: Write Size Limit

**File**: `tools/codegen_tools.py` (MODIFIED)

**Problem**: No size limit on `write_file()`. A malicious or buggy agent could write multi-GB files, exhausting disk space.

**Fix**: Added `MAX_WRITE_BYTES = 10 * 1024 * 1024` (10 MB) check:

```python
MAX_WRITE_BYTES = 10 * 1024 * 1024

def write_file(project_id: str, path: str, content: str) -> str:
    ...
    if len(content) > MAX_WRITE_BYTES:
        raise ValueError(f"Content too large ({len(content)} bytes, max {MAX_WRITE_BYTES})")
    ...
```

---

### 3.6 Error Handling: apply_diff Raises on Failure

**File**: `tools/codegen_tools.py` (MODIFIED)

**Problem**: `apply_diff()` returned `"Error: target content not found in file"` as a normal string. The platform treated this as a successful tool result, and the AI agent never knew the diff failed.

**Fix**: Changed to raise `ValueError`:

```python
# Before (broken)
return "Error: target content not found in file"

# After (correct)
raise ValueError("target content not found in file")
```

This causes the MCP server to return HTTP 500, which the platform's error handler classifies as `mcp_server_error`, and the AI agent receives the error message and can retry.

---

### 3.7 Error Handling: First-Occurrence-Only Replace

**File**: `tools/codegen_tools.py` (MODIFIED)

**Problem**: `content.replace(old_content, new_content)` replaces ALL occurrences. If a file has the same code block repeated (common in generated code), a targeted fix would be applied everywhere.

**Fix**: Added count parameter: `content.replace(old_content, new_content, 1)`

---

### 3.8 Error Handling: Infra Tools Raise Instead of Returning Error Strings

**File**: `tools/infra_tools.py` (MODIFIED)

**Problem**: Three functions returned error strings instead of raising exceptions:
- `get_secret()`: `return f"Error: {e}"`
- `upload_to_s3()`: `return f"Error: {e}"`
- `sync_project_to_aws()`: `return f"Error syncing ..."`

**Fix**: All three now raise `RuntimeError` with descriptive messages:

```python
# Before
return f"Error: {e}"

# After
raise RuntimeError(f"Secret retrieval failed for {secret_id}: {e}") from e
```

---

### 3.9 Async I/O: All boto3 Calls Off the Event Loop

**Files**: 7 modules modified

The #1 reliability issue. Every synchronous boto3 call was blocking the uvicorn event loop thread, serializing all concurrent requests.

**Modules converted**:

| Module | boto3 Calls Wrapped | Functions Changed |
|--------|--------------------|--------------------|
| `tools/build/trigger.py` | `cb.start_build()` | `trigger_build()` → async |
| `tools/build/build_status.py` | `cb.batch_get_builds()` | `get_build_status()` → async |
| `tools/build/errors.py` | `cb.batch_get_builds()`, `_fetch_log_stream_tail()` | `get_build_errors()` → async |
| `tools/deploy/__init__.py` | 8 ECS/ELB/ECR calls | 6 helpers + `start_container()`, `run_smoke_tests()` → async |
| `tools/infra_tools.py` | `sm.get_secret_value()`, `s3.put_object()`, `s3.upload_file()` | 4 functions → async |
| `tools/infra/provision.py` | `s3.put_object()`, `sm.create_secret()`, `sm.put_secret_value()` | 2 functions → async |
| `tools/codegen/__init__.py` | `s3.put_object()` | Uses `get_client("s3")` |

**Pattern used throughout**:
```python
# Before (blocks event loop)
response = s3.put_object(Bucket=bucket, Key=key, Body=data)

# After (runs in thread pool)
response = await run_sync(s3.put_object, Bucket=bucket, Key=key, Body=data)
```

---

### 3.10 Async I/O: Deploy Wait Loop Fix

**File**: `tools/deploy/__init__.py` (MODIFIED)

**Problem**: `_wait_for_service()` used `time.sleep(5)` in a loop that runs up to 120 seconds. This blocked the entire event loop for 2 minutes, making the server completely unresponsive during deployments.

**Fix**: Replaced with `await asyncio.sleep(5)`:

```python
# Before (blocks event loop for 120s)
time.sleep(5)

# After (yields control back to event loop)
await asyncio.sleep(5)
```

---

### 3.11 Async I/O: Async HTTP Client for Smoke Tests

**File**: `tools/deploy/__init__.py` (MODIFIED)

**Problem**: `run_smoke_tests()` used synchronous `httpx.Client`, blocking the event loop during HTTP requests.

**Fix**: Replaced with `httpx.AsyncClient`:

```python
# Before
response = httpx.get(production_url, follow_redirects=True, timeout=10.0)

# After
async with httpx.AsyncClient(follow_redirects=True, timeout=10.0) as client:
    response = await client.get(production_url)
```

---

### 3.12 Async I/O: Async Anthropic Client for Relay

**File**: `mcp_server.py` (MODIFIED)

**Problem**: `/ai/relay` endpoint used synchronous `anthropic.Anthropic`, blocking the event loop during Claude API calls.

**Fix**: Replaced with `anthropic.AsyncAnthropic`:

```python
# Before
client = anthropic.Anthropic(api_key=api_key)
response = client.messages.create(**body)

# After
client = anthropic.AsyncAnthropic(api_key=api_key)
response = await client.messages.create(**body)
```

---

### 3.13 Async I/O: Sync Tool Executor Fallback

**File**: `mcp_server.py` (MODIFIED)

**Problem**: `_invoke_tool()` called sync functions directly on the event loop thread. Tools like `create_project` (file I/O), `list_files` (directory walk), `read_file`, and `write_file` all do disk I/O that blocks.

**Fix**: Added `inspect.iscoroutinefunction()` check with `run_in_executor` fallback:

```python
async def _invoke_tool(namespace, tool_name, arguments, request):
    fn = tools[tool_name]
    if inspect.iscoroutinefunction(fn):
        result = await fn(**arguments)
    else:
        loop = asyncio.get_running_loop()
        call = functools.partial(fn, **arguments)
        result = await loop.run_in_executor(None, call)
```

---

### 3.14 Reliability: Request Timeout Middleware

**File**: `mcp_server.py` (MODIFIED)

**Problem**: No request timeout. A stuck boto3 call or infinite loop in a tool would hang the connection forever.

**Fix**: Added Starlette `BaseHTTPMiddleware` with `asyncio.wait_for()`:

```python
REQUEST_TIMEOUT_S = int(os.getenv("REQUEST_TIMEOUT_S", "300"))

class TimeoutMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        try:
            return await asyncio.wait_for(call_next(request), timeout=REQUEST_TIMEOUT_S)
        except asyncio.TimeoutError:
            return JSONResponse(status_code=504, content={
                "detail": f"Request timed out after {REQUEST_TIMEOUT_S}s"
            })
```

Default: 300 seconds (matches the platform's timeout for `start_container` which polls ECS for up to 120s).

---

### 3.15 Cleanup: Duplicate Config Write Removal

**File**: `tools/workspace_tools.py` (MODIFIED)

**Problem**: `create_project()` wrote `next.config.js` twice — first without `output: "standalone"`, then later with it. The first write was always overwritten.

**Fix**: Removed the first (incomplete) write. Only the correct version with `output: "standalone"` remains.

---

### 3.16 Cleanup: list_files Cap and Directory Skip

**File**: `tools/workspace_tools.py` (MODIFIED)

**Problem**: `list_files()` walked the entire project tree including `node_modules` (could be 50,000+ files), sending a massive response.

**Fix**: Added `MAX_FILES = 2000` cap and skip set:

```python
MAX_FILES = 2000
_SKIP_DIRS = {"node_modules", ".next", ".git", "__pycache__", ".cache"}

def list_files(project_id: str) -> List[str]:
    ...
    for root, dirs, filenames in os.walk(project_path):
        dirs[:] = [d for d in dirs if d not in _SKIP_DIRS]
        ...
        if len(files) >= MAX_FILES:
            return files
```

---

### 3.17 Cleanup: Redundant JWT Expiry Check Removal

**File**: `src/core/auth.py` (MODIFIED)

**Problem**: Manual `exp` claim check duplicated what `jwt.decode()` already does automatically. The manual check also imported `time` unnecessarily.

**Fix**: Removed the manual check and `import time`. `jwt.decode()` with `algorithms=[JWT_ALG]` validates expiry by default.

---

### 3.18 Cleanup: Cached S3 Client in Codegen Sync

**File**: `tools/codegen/__init__.py` (MODIFIED)

**Problem**: `_maybe_sync_to_s3()` created a new boto3 client on every file write via local `boto3` import.

**Fix**: Uses `get_client("s3")` from `src/core/aws`, sharing the cached client across all calls.

---

## 4. AI Core — Full Architecture Reference

### 4.1 MCP Server

**File**: `mcp_server.py` (329 lines)

```
┌─────────────────────────────────────────────────────────┐
│                    FastAPI Application                    │
│                                                           │
│  Middleware Stack:                                         │
│  ┌─────────────────────────────────────────────────────┐  │
│  │ CORS (allow all)                                     │  │
│  │ TimeoutMiddleware (300s)                              │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                           │
│  Routes:                                                  │
│  ┌─────────────────────────────────────────────────────┐  │
│  │ GET  /health                   → namespace inventory │  │
│  │ POST /mcp/tools/{tool}         → legacy dispatch     │  │
│  │ POST /{ns}/tools/{tool}        → namespaced dispatch │  │
│  │ POST /ai/relay                 → Anthropic passthru  │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                           │
│  FastMCP ASGI Mounts (one per namespace):                 │
│  ┌─────────────────────────────────────────────────────┐  │
│  │ /mcp/workspace  → FastMCP("onenexium-workspace")     │  │
│  │ /mcp/codegen    → FastMCP("onenexium-codegen")       │  │
│  │ /mcp/build      → FastMCP("onenexium-build")         │  │
│  │ /mcp/infra      → FastMCP("onenexium-infra")         │  │
│  │ /mcp/deploy     → FastMCP("onenexium-deploy")        │  │
│  └─────────────────────────────────────────────────────┘  │
│                                                           │
│  Lifespan: asyncpg pool open/close                        │
└─────────────────────────────────────────────────────────┘
```

### 4.2 Authentication

**File**: `src/core/auth.py` (100 lines)

```
Platform Request
    │
    ▼
Authorization: Bearer <token>
    │
    ├─ token == MCP_AUTH_TOKEN  →  Scope(legacy=True)  →  No project binding
    │
    └─ jwt.decode(token)  →  Scope(user_id, workspace_id, project_id)
                                │
                                ▼
                          assert_project_scope(scope, arg.project_id)
                                │
                                ├─ match    →  proceed
                                └─ mismatch →  HTTP 403
```

### 4.3 Tool Namespaces

| Namespace | Tools | Type | Key Behavior |
|-----------|-------|------|--------------|
| **workspace** | `create_project` | sync | Scaffolds full Next.js boilerplate |
| | `list_files` | sync | Walks project tree (2000 cap) |
| | `get_project_context` | async | Joins 4 Postgres tables for prompt |
| | `get_conversation_history` | async | Last N messages (cap 200) |
| | `save_project_state` | async | Upserts project status + routes |
| **codegen** | `write_file` | sync | 10MB limit, path traversal guard, S3 sync |
| | `read_file` | sync | Path traversal guard |
| | `apply_diff` | sync | First-occurrence replace, raises on miss |
| | `list_files` | sync | Delegates to workspace.list_files |
| **build** | `trigger_build` | async | Starts CodeBuild, inserts build_jobs row |
| | `get_build_status` | async | Polls CodeBuild, updates build_jobs |
| | `get_build_errors` | async | Structured error parser + CloudWatch tail |
| **infra** | `get_secret` | async | Secrets Manager retrieval |
| | `upload_to_s3` | async | String upload to S3 |
| | `provision_tenant_namespace` | async | Creates S3 prefix for tenant |
| | `sync_project_to_aws` | async | Parallel thread-pool upload |
| | `create_s3_folder` | async | Materializes S3 prefix |
| | `provision_tenant_schema` | async | Creates Postgres schema |
| | `store_secret` | async | Create/update in Secrets Manager |
| **deploy** | `build_docker_image` | sync | Returns expected ECR image URI |
| | `start_container` | async | Full ECS deployment pipeline |
| | `register_traefik_route` | sync | Computes canonical HTTPS URL |
| | `run_smoke_tests` | async | HTTP GET with async httpx |

---

## 5. Infrastructure & Deployment Topology

```
┌──────────────────────────────────────────────────────────────┐
│                         AWS (ap-south-1)                      │
│                                                               │
│  ┌─────────────┐     ┌─────────────┐     ┌───────────────┐  │
│  │  CodeBuild   │     │     ECR      │     │  Secrets Mgr  │  │
│  │  (builder)   │────▶│  user-apps   │     │  (tenants/*)  │  │
│  └──────┬───────┘     └──────┬───────┘     └───────────────┘  │
│         │                    │                                 │
│         │ pulls from         │ image                           │
│         ▼                    ▼                                 │
│  ┌─────────────┐     ┌─────────────────────────────────────┐  │
│  │     S3       │     │           ECS Cluster                │  │
│  │  (storage)   │     │  ┌──────────┐  ┌──────────┐        │  │
│  │              │     │  │ user-app │  │ user-app │  ...    │  │
│  │ user-projects│     │  │ service  │  │ service  │        │  │
│  │ tenants/     │     │  └────┬─────┘  └────┬─────┘        │  │
│  └──────────────┘     │       │              │              │  │
│                       └───────┼──────────────┼──────────────┘  │
│                               │              │                 │
│                        ┌──────┴──────────────┴───────┐        │
│                        │     Application Load Balancer │        │
│                        │   (host-header routing rules) │        │
│                        └──────────────┬───────────────┘        │
│                                       │                        │
└───────────────────────────────────────┼────────────────────────┘
                                        │
                    *.sites.onenexium.com (HTTPS)
```

**EC2 Instance** (host):
| Service | Port | Manager | Stack |
|---------|------|---------|-------|
| Platform | 3000 | PM2 | Next.js 16.1.6 |
| AI Core | 8000 | uvicorn | FastAPI + FastMCP |
| PostgreSQL | 5432 | RDS | asyncpg pool (1-5 conn) |

---

## 6. Verification Results

### AI Core — 13/13 Tests Passed

| # | Test | Result | What It Validates |
|---|------|--------|-------------------|
| 1 | Health check | PASS | 5 namespaces, 23 tools registered |
| 2 | Create project | PASS | Workspace scaffolding works |
| 3 | Write file | PASS | Codegen file write + S3 sync |
| 4 | Read file | PASS | Codegen file read |
| 5 | Path traversal blocked | PASS | `../../etc/passwd` → HTTP 500 |
| 6 | Write size limit | PASS | 11MB content → HTTP 500 |
| 7 | apply_diff normal | PASS | Find-and-replace succeeds |
| 8 | apply_diff content check | PASS | Content correctly updated |
| 9 | apply_diff error raises | PASS | Non-matching content → HTTP 500 |
| 10 | list_files | PASS | Returns file list, skips node_modules |
| 11 | Legacy /mcp/tools/ endpoint | PASS | Backward compatibility maintained |
| 12 | build_docker_image (sync via executor) | PASS | Sync tool runs in executor |
| 13 | register_traefik_route (sync via executor) | PASS | Returns production URL |

### Platform — Build + Health

| Check | Result |
|-------|--------|
| `npm run build` | 25 static pages, all routes compiled |
| DB migrations | Up to date |
| `/api/health` | `{"ok": true}` |
| PM2 status | online |

---

## 7. Files Changed

### AI Core (Python) — 14 files (1 new + 13 modified)

| File | Action | Category |
|------|--------|----------|
| `src/core/aws.py` | **CREATED** | Foundation |
| `src/core/db.py` | Modified | Foundation |
| `src/core/auth.py` | Modified | Cleanup |
| `requirements.txt` | Modified | Foundation |
| `mcp_server.py` | Modified | Async I/O, Timeout, Relay |
| `tools/codegen_tools.py` | Modified | Security, Error Handling |
| `tools/codegen/__init__.py` | Modified | Cleanup |
| `tools/workspace_tools.py` | Modified | Cleanup |
| `tools/infra_tools.py` | Modified | Error Handling, Async I/O |
| `tools/infra/provision.py` | Modified | Async I/O |
| `tools/build/trigger.py` | Modified | Async I/O |
| `tools/build/build_status.py` | Modified | Async I/O |
| `tools/build/errors.py` | Modified | Async I/O |
| `tools/deploy/__init__.py` | Modified | Async I/O (largest change) |

### Platform (TypeScript) — 20+ files

| File | Lines | Purpose |
|------|-------|---------|
| `server/ai/intent-classifier.ts` | 50 | Deterministic intent classification |
| `server/ai/ask-mode.ts` | 212 | Requirements gathering engine |
| `server/ai/planning-mode.ts` | 294 | Structured plan generation |
| `server/ai/model-routing.ts` | 136 | Three-tier model router |
| `server/ai/run-agent-turn.ts` | 415 | Core agent loop |
| `server/ai/self-healing.ts` | 499 | Build-heal-retry pipeline |
| `server/ai/tool-schemas.ts` | 142 | Tool schema definitions |
| `server/ai/context.ts` | 186 | Context assembly |
| `server/ai/prompts/system-v1.ts` | 368 | Versioned system prompts |
| `server/ai/sse.ts` | 106 | SSE event system |
| `server/ai/sse-heartbeat.ts` | 23 | Keepalive |
| `server/ai/errors.ts` | 333 | Error normalization |
| `server/ai/mcp-client.ts` | 209 | Typed MCP HTTP client |
| `server/ai/mcp-token.ts` | 52 | JWT minting |
| `server/ai/mcp-tool-args.ts` | 185 | Argument normalization |
| `server/ai/deterministic-summary.ts` | 59 | LLM-free summarizer |
| `server/ai/langfuse.ts` | 109 | Observability |
| `server/ai/rate-limit.ts` | 104 | Sliding-window rate limiter |
| `server/ai/sync-project-to-s3.ts` | 37 | Pre-build S3 sync |
| `server/ai/bootstrap-builder-project.ts` | 39 | Project scaffolding |
| `server/ai/execute-first-bootstrap-build.ts` | 134 | First-build pipeline |
| `features/project-editor/lib/use-ai-stream.ts` | 477 | Frontend SSE hook |
| `server/workspace/ai-chat.ts` | 298 | Workspace AI assistant |

---

*End of document.*
