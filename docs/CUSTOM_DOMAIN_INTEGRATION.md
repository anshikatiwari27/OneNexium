# Custom Domain Integration — Complete Technical Reference

**Scope:** End-to-end documentation of the custom domain feature in the OneNexium platform — from the user adding a domain in the UI, through DNS verification, SSL certificate provisioning (ACM), ALB listener rule creation, to the site going live.

**Last updated:** 2026-04-30

---

## Table of Contents

1. [Overview](#1-overview)
2. [Architecture](#2-architecture)
3. [Domain Lifecycle (State Machine)](#3-domain-lifecycle-state-machine)
4. [Database Schema](#4-database-schema)
5. [Server-Side Domain Logic](#5-server-side-domain-logic)
6. [DNS Verification System](#6-dns-verification-system)
7. [SSL Certificate Provisioning (ACM)](#7-ssl-certificate-provisioning-acm)
8. [ALB Listener Rule & Routing](#8-alb-listener-rule--routing)
9. [MCP Tool — `register_custom_domain`](#9-mcp-tool--register_custom_domain)
10. [API Routes](#10-api-routes)
11. [Server Actions](#11-server-actions)
12. [React Hooks (Client-Side Data Layer)](#12-react-hooks-client-side-data-layer)
13. [UI — Domains Panel](#13-ui--domains-panel)
14. [Access Control (RBAC)](#14-access-control-rbac)
15. [Tenant App Host & Public URL Resolution](#15-tenant-app-host--public-url-resolution)
16. [Platform ↔ AI Core Communication](#16-platform--ai-core-communication)
17. [Environment Variables](#17-environment-variables)
18. [Apex vs Subdomain Handling](#18-apex-vs-subdomain-handling)
19. [Polling & Auto-Progression](#19-polling--auto-progression)
20. [Error Handling & Edge Cases](#20-error-handling--edge-cases)
21. [File Index](#21-file-index)
22. [User-Facing Flow (Step by Step)](#22-user-facing-flow-step-by-step)
23. [Infrastructure Dependencies](#23-infrastructure-dependencies)
24. [Security Considerations](#24-security-considerations)
25. [Troubleshooting](#25-troubleshooting)

---

## 1. Overview

The custom domain feature allows users to connect their own domain (e.g., `app.example.com` or `example.com`) to a deployed OneNexium project. The domain replaces the default `{subdomain}.sites.onenexium.com` URL with the user's branded domain, complete with automatic SSL via AWS Certificate Manager (ACM).

**Key capabilities:**
- Add one or more custom domains per project
- Automatic DNS ownership verification via TXT records
- Automatic SSL certificate provisioning via ACM DNS validation
- ALB host-header routing to the correct ECS service
- Support for both apex domains (A records) and subdomains (CNAME records)
- Real-time status polling with automatic state progression
- Full RBAC integration (owner/editor can manage; viewers are read-only)

---

## 2. Architecture

```
User's DNS Provider                  Cloudflare (onenexium.com)
┌──────────────────┐                ┌─────────────────────────┐
│ TXT  _onenexium- │                │ *.sites.onenexium.com   │
│      verify.X.com│                │   → Runtime EIP         │
│ CNAME X.com →    │                │ proxy.sites.onenexium   │
│   proxy.sites.   │                │   .com → ALB DNS        │
│   onenexium.com  │                └─────────────────────────┘
│ CNAME _acm.X.com │
│   → ACM value    │
└────────┬─────────┘
         │
         ▼
┌─────────────────────────────────────────────────────────────┐
│                     AWS ap-south-1                          │
│                                                             │
│  ┌──────────────────────────────────────────────────────┐   │
│  │                  ALB (onenexium-alb)                  │   │
│  │  :443 HTTPS listener                                  │   │
│  │    ┌─────────────────────────────────┐                │   │
│  │    │ SNI: ACM cert for custom domain │                │   │
│  │    │ Rule: Host == custom.domain.com │                │   │
│  │    │   → Forward to project TG       │                │   │
│  │    └─────────────────────────────────┘                │   │
│  └──────────────────────────────────────────────────────┘   │
│                          │                                   │
│                          ▼                                   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │ ECS Service (site-{project_id})                      │   │
│  │   Target Group: site-{project_id}                     │   │
│  │   Container: Next.js app on port 3000                 │   │
│  └──────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌──────────────┐  ┌──────────────┐                        │
│  │ ACM          │  │ Platform EC2 │                        │
│  │ Certificate  │  │ (Next.js     │                        │
│  │ Manager      │  │  + AI Core)  │                        │
│  └──────────────┘  └──────────────┘                        │
└─────────────────────────────────────────────────────────────┘
```

**Data flow:**
1. **Platform (Next.js)** handles UI, server actions, and domain business logic
2. **AI Core (FastAPI)** provides the `register_custom_domain` MCP tool that talks to ACM and ELBv2
3. **ACM** manages SSL certificates with DNS validation
4. **ALB** routes traffic via host-header rules with SNI certificate selection
5. **ECS** runs the tenant application container

---

## 3. Domain Lifecycle (State Machine)

### Domain Status (`status` column)

```
pending ──► verifying ──► verified ──► live
   │            │              │
   └────────────┴──────────────┴──► failed
```

| Status | Meaning |
|--------|---------|
| `pending` | Domain added, user needs to configure DNS records |
| `verifying` | DNS TXT lookup in progress |
| `verified` | TXT record confirmed, ready for SSL provisioning |
| `live` | SSL active, ALB rule in place, domain is serving traffic |
| `failed` | DNS verification or SSL provisioning failed |

### SSL Status (`ssl_status` column)

```
none ──► pending ──► active
              │
              └──► failed
```

| SSL Status | Meaning |
|------------|---------|
| `none` | No SSL certificate requested yet |
| `pending` | ACM certificate requested, waiting for DNS validation CNAME |
| `active` | Certificate issued and attached to ALB listener |
| `failed` | Certificate validation failed |

### Combined State Transitions

```
1. User adds domain
   → status=pending, ssl_status=none

2. User clicks "Verify"
   → status=verifying (during check)
   → status=verified (TXT matches) OR status=failed (TXT missing/wrong)

3. On successful verification, auto-provision fires
   → ssl_status=pending (ACM cert requested)
   → User adds ACM CNAME record
   → Poll detects cert issued → ssl_status=active, status=live

4. Alternative: cert already issued (reuse)
   → ACM cert attached to ALB + host-header rule created
   → status=live, ssl_status=active
```

---

## 4. Database Schema

**Table:** `project_domains` (migration: `0007_project_panels.sql`)

```sql
CREATE TABLE IF NOT EXISTS "project_domains" (
    "id"                  uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
    "project_id"          uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    "domain"              text NOT NULL,
    "status"              text DEFAULT 'pending' NOT NULL,
    "ssl_status"          text DEFAULT 'none' NOT NULL,
    "verification_token"  text NOT NULL,
    "last_checked_at"     timestamp with time zone,
    "verified_at"         timestamp with time zone,
    "created_at"          timestamp with time zone DEFAULT now() NOT NULL
);
```

**Indexes:**
- `project_domains_domain_unique` — unique index on `lower(domain)` (case-insensitive global uniqueness)
- `project_domains_project_id_idx` — fast lookup by project
- `project_domains_status_idx` — query by lifecycle state

**Drizzle ORM definition:** `server/db/schema.ts` → `projectDomains` table

**TypeScript types exported:**
- `ProjectDomainRow` — full database row type
- `NewProjectDomainRow` — insert type

---

## 5. Server-Side Domain Logic

**File:** `server/project/domains.ts`

This is the core business logic module. It exports the following functions:

### Types

```typescript
type DomainStatus = "pending" | "verifying" | "verified" | "live" | "failed"
type SslStatus = "none" | "pending" | "active" | "failed"

type ProjectDomainDTO = {
  id: string
  domain: string
  isApex: boolean
  status: DomainStatus
  sslStatus: SslStatus
  verificationRecord: { type: "TXT"; name: string; value: string }
  routingRecord: RoutingRecord  // CNAME for subdomains, A for apex
  cnameTarget: string           // e.g. proxy.sites.onenexium.com
  lastCheckedAt: number | null
  verifiedAt: number | null
  createdAt: number
  verifyHint?: string           // diagnostic message on failed verify
  sslValidationRecord?: SslValidationRecord  // ACM CNAME when cert pending
}
```

### Functions

| Function | Purpose | Access Level |
|----------|---------|--------------|
| `listProjectDomains(userId, projectId)` | List all domains for a project | Viewer+ |
| `addProjectDomain(userId, projectId, rawDomain)` | Add a new domain, generate verification token | Editor+ |
| `getProjectDomain(userId, projectId, domainId)` | Get a single domain's current state | Viewer+ |
| `verifyProjectDomain(userId, projectId, domainId)` | Perform DNS TXT check, update status | Editor+ |
| `removeProjectDomain(userId, projectId, domainId)` | Delete a domain | Owner only |
| `provisionVerifiedDomain(userId, projectId, domainId)` | Register with ACM + ALB, transition to live | Editor+ |

### Domain Normalization & Validation

```typescript
const DOMAIN_REGEX = /^(?=.{1,253}$)(?!-)[a-z0-9-]+(\.[a-z0-9-]+)+$/i
```

`normalizeDomain()` strips `http://`/`https://` prefixes, trailing slashes, converts to lowercase, and validates against the regex. Invalid input throws `WorkspaceError("BAD_REQUEST")`.

### Clash Detection

When adding a domain, the system checks for existing entries:
- Same project → `CONFLICT: "Domain is already attached to this project."`
- Different project → `CONFLICT: "Domain is already claimed by another project."`

### Verification Token Generation

```typescript
const verificationToken = `onx_${randomBytes(18).toString("hex")}`
```

Produces a 36-character hex string prefixed with `onx_`, stored in the `verification_token` column.

### Automatic Provisioning After Verification

When `verifyProjectDomain()` succeeds (TXT record matches), it fires `provisionVerifiedDomainBackground()` — a fire-and-forget wrapper that calls `provisionVerifiedDomain()` and logs errors without throwing, so the user immediately sees "verified" status.

### DTO Enrichment

`enrichDto()` resolves ALB IPs (via DNS lookup of `proxy.sites.onenexium.com`) for apex domains, populating the `A` record values. Results are cached for 5 minutes.

---

## 6. DNS Verification System

**File:** `server/project/dns-txt-verification.ts`

### Public DNS Resolvers

Verification queries public DNS (not VPC/host DNS) to match what users see:

```typescript
const PUBLIC_DNS_SERVERS = ["1.1.1.1", "1.0.0.1", "8.8.8.8", "8.8.4.4"]
```

A `node:dns/promises` `Resolver` instance is created with these servers for each lookup.

### TXT Record Lookup

`resolveTxtForVerification(fqdn)` performs the following:
1. Tries the FQDN as-is, without trailing dot, and with trailing dot
2. Collects all TXT record values across all variants
3. Normalizes values (strips display quotes, joins multi-part records)
4. Returns `{ values: string[], tried: string, lastErrorCode?: string }`

### Matching Logic

```typescript
valuesMatchExpectedToken(values, expectedToken)
```

Case-insensitive comparison of trimmed values against the expected verification token.

### What Users Must Add

The user creates a **TXT** record at:
- **Name:** `_onenexium-verify.{domain}` (e.g., `_onenexium-verify.app.example.com`)
- **Value:** The `verification_token` from the database (e.g., `onx_a1b2c3d4e5f6...`)

### Error Diagnostics

When verification fails, the system provides a `verifyHint`:
- **No TXT found:** `"No TXT value found at _onenexium-verify.X using public DNS (ENOTFOUND). Confirm the record name matches exactly, wait for propagation, then try again."`
- **Wrong value:** `"A TXT record exists at _onenexium-verify.X, but it does not match this project's verification token. Copy the value from this screen exactly (no extra quotes or spaces)."`

---

## 7. SSL Certificate Provisioning (ACM)

**File:** `onenexium-ai-core/tools/deploy/__init__.py` → `register_custom_domain()`

The SSL lifecycle is managed entirely through AWS Certificate Manager (ACM) with DNS validation.

### Certificate Request Flow

```
1. Check for existing ACM cert for this domain
   ├─ None exists → Request new cert (DNS validation)
   │   └─ Return status="cert_pending" + validation CNAME records
   ├─ Status PENDING_VALIDATION → Return validation records
   ├─ Status FAILED → Return cert_failed
   └─ Status ISSUED → Proceed to ALB attachment
```

### ACM Certificate Request

```python
resp = acm.request_certificate(
    DomainName=custom_domain,
    ValidationMethod="DNS",
)
```

After requesting, the system waits 2 seconds for ACM to populate validation records, then describes the certificate to extract them.

### Validation Records

ACM provides DNS validation CNAME records that the user must add:

```json
{
  "name": "_abc123.app.example.com",
  "type": "CNAME",
  "value": "_def456.acm-validations.aws"
}
```

These are returned to the platform as `validationRecords` and displayed in the UI as the "SSL CNAME" record.

### Certificate States

| ACM Status | Platform Response |
|------------|------------------|
| (none) | Requests new cert, returns `cert_pending` |
| `PENDING_VALIDATION` | Returns validation records, `cert_pending` |
| `ISSUED` | Attaches to ALB, creates rule, returns `live` |
| `FAILED` | Returns `cert_failed` |

---

## 8. ALB Listener Rule & Routing

**File:** `onenexium-ai-core/tools/deploy/__init__.py`

Once the ACM certificate is `ISSUED`, the system performs two ALB operations:

### Step 1: Attach Certificate to ALB Listener (SNI)

```python
elb.add_listener_certificates(
    ListenerArn=ALB_HTTPS_LISTENER_ARN,
    Certificates=[{"CertificateArn": cert_arn}],
)
```

This adds the custom domain's certificate to the ALB's HTTPS listener for SNI-based TLS termination. Duplicate attachments are handled gracefully (`DuplicateCertificate` error is caught).

### Step 2: Create/Update Host-Header Rule

The system either reuses an existing rule or creates a new one:

```python
# New rule
elb.create_rule(
    ListenerArn=ALB_HTTPS_LISTENER_ARN,
    Priority=priority,
    Conditions=[{"Field": "host-header", "Values": [custom_domain]}],
    Actions=[{"Type": "forward", "TargetGroupArn": tg_arn}],
)
```

- **Target group:** Reuses the project's existing target group (`site-{project_id}`)
- **Priority:** Automatically assigned from 11-898 range (avoids collisions)
- **Host-header match:** Exact match on the custom domain

### Existing Rule Detection

`_find_custom_domain_rule_sync()` paginates through all ALB listener rules looking for a host-header condition matching the custom domain. If found, the existing rule is updated instead of creating a new one.

---

## 9. MCP Tool — `register_custom_domain`

**Registered in:** `onenexium-ai-core/mcp_server.py` under the `deploy` namespace

**Endpoint:** `POST /deploy/tools/register_custom_domain` (or legacy `POST /mcp/tools/register_custom_domain`)

### Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `project_id` | `str` | UUID of the project |
| `subdomain` | `str` | Project's subdomain (fallback identifier) |
| `custom_domain` | `str` | The custom domain to register (e.g., `app.example.com`) |

### Response States

```python
# Certificate requested — user must add DNS validation CNAME
{"ok": False, "status": "cert_pending", "certArn": "...", "validationRecords": [...]}

# Certificate validation failed
{"ok": False, "status": "cert_failed", "certArn": "...", "message": "..."}

# Domain is live — cert issued, ALB rule created
{"ok": True, "status": "live", "productionUrl": "https://custom.domain.com", "certArn": "..."}
```

### Authentication

Authenticated via HS256 JWT (`MCP_AUTH_TOKEN` shared secret). The platform mints a short-lived token (5 minutes) before calling the tool:

```typescript
const token = await mintMcpToken({ userId, projectId, ttlSeconds: 5 * 60 })
```

---

## 10. API Routes

### POST `/api/projects/[projectId]/domains/[id]/verify`

**File:** `app/api/projects/[projectId]/domains/[id]/verify/route.ts`

- **Auth:** Session-based (NextAuth)
- **Validates:** UUID format for projectId and domainId
- **Calls:** `verifyProjectDomain(userId, projectId, id)`
- **Returns:** `{ ok: true, data: ProjectDomainDTO }` or error with appropriate HTTP status

### GET `/api/projects/[projectId]/domains/[id]/status`

**File:** `app/api/projects/[projectId]/domains/[id]/status/route.ts`

- **Auth:** Session-based (NextAuth)
- **Purpose:** Polling endpoint for real-time status updates
- **Auto-progression:** When `status === "verified"` and `sslStatus === "pending"`, automatically re-attempts provisioning to check if the ACM cert has been issued
- **Returns:** Current domain state (may be updated if cert transitioned)

---

## 11. Server Actions

**File:** `features/project-editor/actions/domains-actions.ts`

All server actions follow the `Result<T>` pattern: `{ ok: true, data: T } | { ok: false, error: string }`.

| Action | Parameters | Calls |
|--------|------------|-------|
| `listProjectDomainsAction` | `{ projectId }` | `domains.listProjectDomains()` |
| `addProjectDomainAction` | `{ projectId, domain }` | `domains.addProjectDomain()` |
| `verifyProjectDomainAction` | `{ projectId, domainId }` | `domains.verifyProjectDomain()` |
| `removeProjectDomainAction` | `{ projectId, domainId }` | `domains.removeProjectDomain()` |
| `provisionProjectDomainAction` | `{ projectId, domainId }` | `domains.provisionVerifiedDomain()` |

All actions resolve the `userId` from the session via `requireUserId()`.

---

## 12. React Hooks (Client-Side Data Layer)

**File:** `features/project-editor/lib/project-panel-hooks.ts`

Built on TanStack Query (React Query).

| Hook | Type | Query Key | Description |
|------|------|-----------|-------------|
| `useProjectDomains(projectId)` | Query | `["project-editor", projectId, "domains"]` | Lists all domains |
| `useAddProjectDomain(projectId)` | Mutation | — | Adds domain, invalidates list |
| `useVerifyProjectDomain(projectId)` | Mutation | — | Triggers DNS verification |
| `useRemoveProjectDomain(projectId)` | Mutation | — | Removes domain, invalidates list |
| `useProvisionProjectDomain(projectId)` | Mutation | — | Triggers SSL/ALB provisioning |
| `useProjectDomainStatus(projectId, domainId, status, sslStatus)` | Query | `["project-editor", projectId, "domains", "status", domainId]` | Polls status endpoint |

### Polling Behavior

`useProjectDomainStatus` enables `refetchInterval: 30_000` (30 seconds) when:
- `status` is `pending`, `verifying`, or `verified`
- `sslStatus` is `pending`

Polling stops when the domain reaches `live` or `failed` state.

---

## 13. UI — Domains Panel

**File:** `features/project-editor/panels/domains-panel.tsx`

### Panel Structure

The `DomainsPanel` component renders:
1. **Header** with "Add" button
2. **Empty state** when no domains exist
3. **Domain list** — each domain rendered as a `DomainRow` with an expandable 5-step tracker

### 5-Step Progress Tracker

Each domain shows a step-by-step progression:

| Step | Title | Active When |
|------|-------|-------------|
| 1 | Domain added | Always done after adding |
| 2 | Configure DNS | status=pending (shows DNS records to add) |
| 3 | DNS verified | status=verifying/verified/failed |
| 4 | Route & SSL | Provisioning in progress or failed |
| 5 | Live | Domain is fully live |

### Step State Derivation

`deriveSteps()` maps `(status, sslStatus)` to visual states:

| Domain State | Step States |
|--------------|-------------|
| `pending` | done, **current**, waiting, waiting, waiting |
| `verifying` | done, done, **current**, waiting, waiting |
| `verified` | done, done, done, **current**, waiting |
| `verified` + `ssl_pending` | done, done, done, **current** (with spinner), waiting |
| `failed` (DNS) | done, done, **error**, waiting, waiting |
| `failed` (SSL) | done, done, done, **error**, waiting |
| `live` | done, done, done, done, **done** |

### DNS Record Display

The panel shows the required DNS records contextually:

**For subdomains (e.g., `app.example.com`):**
- **CNAME** → `proxy.sites.onenexium.com`
- **TXT** at `_onenexium-verify.app.example.com` → verification token

**For apex domains (e.g., `example.com`):**
- **A** records → ALB IP addresses (resolved dynamically)
- **TXT** at `_onenexium-verify.example.com` → verification token

**When SSL cert is pending validation:**
- **CNAME** (SSL) → ACM validation record (shown with amber styling)

### Interactive Elements

- **Copy buttons** on each DNS record value
- **"I've added these — Verify"** button triggers DNS check
- **"Retry — Go Live"** button on provisioning failure
- **"Remove domain"** with confirmation dialog
- **"Open" link** when domain is live
- **Live banner** with shield icon and direct link

### Add Domain Dialog

Modal dialog with domain input field, validation, and add/cancel buttons.

---

## 14. Access Control (RBAC)

**File:** `server/project/access.ts`

| Operation | Required Role | Function |
|-----------|--------------|----------|
| List domains | Viewer, Editor, Owner | `requireProjectAccess()` |
| Get domain | Viewer, Editor, Owner | `requireProjectAccess()` |
| Add domain | Editor, Owner | `requireProjectWriteAccess()` |
| Verify domain | Editor, Owner | `requireProjectWriteAccess()` |
| Provision domain | Editor, Owner | `requireProjectWriteAccess()` |
| Remove domain | **Owner only** | `requireProjectOwner()` |

Access is checked at the start of every server-side function. Unauthorized access throws `WorkspaceError("FORBIDDEN")`.

---

## 15. Tenant App Host & Public URL Resolution

### Server-Side

**File:** `server/lib/tenant-app-host.ts`

```typescript
const DEFAULT_TENANT_APP_HOST_SUFFIX = "sites.onenexium.com"

function getTenantAppHostSuffix(): string
  // Reads process.env.APPS_DOMAIN, falls back to default
```

The CNAME target for custom domains is `proxy.{suffix}` (e.g., `proxy.sites.onenexium.com`).

### Client-Side

**File:** `shared/lib/project-public-site-url.ts`

```typescript
function getProjectPublicSiteUrl(project): string | null
  // Prefers productionUrl, then constructs from subdomain + APPS_DOMAIN
```

When a custom domain goes live, `provisionVerifiedDomain()` updates `projects.productionUrl` to `https://{custom_domain}`, so all subsequent URL displays use the custom domain.

---

## 16. Platform ↔ AI Core Communication

### MCP Client

**File:** `server/ai/mcp-client.ts`

The platform calls the AI core's tools via typed HTTP client:

```typescript
callToolByName<RegisterCustomDomainResult>(
  "register_custom_domain",
  { project_id, subdomain, custom_domain },
  { token, timeoutMs: 120_000 },
)
```

- **Base URL:** `MCP_BASE_URL` env var
- **Auth:** Bearer token (HS256 JWT)
- **Retries:** Up to 3 attempts with exponential backoff (250ms base)
- **Timeout:** 120 seconds for domain registration (longer than default 60s)
- **4xx errors** (except 429) are not retried

### MCP Token Minting

**File:** `server/ai/mcp-token.ts`

```typescript
const token = await mintMcpToken({
  userId,
  projectId,
  ttlSeconds: 5 * 60,  // 5 minutes
})
```

JWT claims: `{ sub: userId, pid: projectId, wid?: workspaceId, exp, iat }`

---

## 17. Environment Variables

| Variable | Where | Default | Purpose |
|----------|-------|---------|---------|
| `APPS_DOMAIN` | Platform server | `sites.onenexium.com` | Tenant site host suffix |
| `NEXT_PUBLIC_APPS_DOMAIN` | Platform client | `sites.onenexium.com` | Client-side URL construction |
| `MCP_BASE_URL` | Platform | (required) | AI core HTTP base URL |
| `MCP_AUTH_TOKEN` | Both | `onenexium-dev-token` (dev) | Shared secret for JWT signing/verification |
| `ALB_HTTPS_LISTENER_ARN` | AI Core | (hardcoded default) | ALB listener for rule creation |
| `VPC_ID` | AI Core | `vpc-010645b24f8d5dff1` | VPC for target group creation |
| `ECS_CLUSTER` | AI Core | `onenexium-cluster` | ECS cluster for services |
| `AWS_REGION` | AI Core | `ap-south-1` | AWS region |

---

## 18. Apex vs Subdomain Handling

**Detection logic:**

```typescript
function isApexDomain(domain: string): boolean {
  return domain.split(".").length <= 2
}
```

| Type | Example | Routing Record | Why |
|------|---------|----------------|-----|
| Subdomain | `app.example.com` | CNAME → `proxy.sites.onenexium.com` | Standard CNAME redirect |
| Apex | `example.com` | A → ALB IP addresses | CNAME not allowed at zone apex (RFC restriction) |

For apex domains, the platform resolves the ALB's current IP addresses via `dns.resolve4()` on `proxy.sites.onenexium.com` and presents them as A records. These IPs are cached for 5 minutes.

**Important:** A records for apex domains may change if ALB IP addresses change. Users should be aware that A records are less reliable than CNAME for long-term stability. CNAME flattening (supported by Cloudflare and some other providers) is a better option for apex domains.

---

## 19. Polling & Auto-Progression

### Client-Side Polling

The `useProjectDomainStatus` hook polls `GET /api/projects/{id}/domains/{domainId}/status` every 30 seconds while the domain is in a transitional state.

### Server-Side Auto-Progression

The status endpoint (`status/route.ts`) does more than just return data — when `status=verified` and `sslStatus=pending`, it automatically calls `provisionVerifiedDomain()` on each poll. This:

1. Checks if the ACM certificate has been issued
2. If issued: attaches to ALB, creates listener rule, transitions to `live`
3. If still pending: returns current state (polling continues)
4. If failed: returns error state (polling stops)

### Fire-and-Forget After Verification

`provisionVerifiedDomainBackground()` wraps the provisioning call so that DNS verification returns immediately ("verified") while SSL setup proceeds asynchronously. If the background provisioning fails, the user can retry via the "Go Live" button.

---

## 20. Error Handling & Edge Cases

### Domain Validation Errors

| Error | Trigger | Response |
|-------|---------|----------|
| Invalid format | User enters `not-a-domain` | `BAD_REQUEST: "Enter a valid domain, e.g. app.example.com"` |
| Already on this project | Duplicate add | `CONFLICT: "Domain is already attached to this project."` |
| Claimed by another project | Another project owns it | `CONFLICT: "Domain is already claimed by another project."` |

### DNS Verification Errors

| Scenario | `verifyHint` |
|----------|--------------|
| No TXT record found | Detailed message with the queried name and DNS error code |
| TXT exists but wrong value | Message about exact match requirement |

### MCP / Provisioning Errors

- `McpToolError` on network/timeout → `"Failed to register custom domain: {message}"`
- Domain not in `verified`/`failed`/`live` state → `BAD_REQUEST: "Domain must be verified before it can go live."`
- ACM cert failed → `sslStatus: "failed"`, user can retry

### Graceful Degradation

- If `MCP_BASE_URL` is not set, all provisioning calls fail with a clear error
- If `MCP_AUTH_TOKEN` is not set, token minting fails with a descriptive error
- If ALB IP resolution fails, cached IPs from last successful lookup are used
- If background provisioning fails after verification, the domain stays at `verified` — user can retry manually

---

## 21. File Index

### Platform (Next.js) — `onenexium_platform/`

| File | Purpose |
|------|---------|
| `server/db/schema.ts` | `projectDomains` table definition (Drizzle ORM) |
| `drizzle/migrations/0007_project_panels.sql` | SQL migration creating `project_domains` table |
| `server/project/domains.ts` | Core domain business logic (CRUD, verify, provision) |
| `server/project/dns-txt-verification.ts` | Public DNS TXT record lookup and matching |
| `server/project/access.ts` | RBAC helpers (requireProjectAccess, etc.) |
| `server/lib/tenant-app-host.ts` | `APPS_DOMAIN` resolution |
| `shared/lib/project-public-site-url.ts` | Client-side URL construction |
| `server/ai/mcp-client.ts` | Typed HTTP client for AI core tool calls |
| `server/ai/mcp-token.ts` | HS256 JWT minting for MCP auth |
| `features/project-editor/actions/domains-actions.ts` | Next.js server actions |
| `features/project-editor/lib/project-panel-hooks.ts` | React Query hooks (lines 282-387) |
| `features/project-editor/panels/domains-panel.tsx` | UI component — full domains panel |
| `app/api/projects/[projectId]/domains/[id]/verify/route.ts` | POST endpoint for DNS verification |
| `app/api/projects/[projectId]/domains/[id]/status/route.ts` | GET endpoint for polling + auto-provision |

### AI Core (FastAPI) — `onenexium-ai-core/`

| File | Purpose |
|------|---------|
| `mcp_server.py` | FastAPI app, namespace routing, `register_custom_domain` registered in `deploy` namespace |
| `tools/deploy/__init__.py` | `register_custom_domain()` — ACM cert + ALB rule logic |
| `src/core/auth.py` | JWT verification and project scope assertion |
| `src/core/aws.py` | `get_client()` boto3 helper, `run_sync()` executor |

---

## 22. User-Facing Flow (Step by Step)

### Adding a Custom Domain

1. User opens the project editor and navigates to the **Domains** panel
2. Clicks **"Add"** → enters domain (e.g., `app.example.com`) → clicks **"Add domain"**
3. Server validates, checks for clashes, generates a verification token, creates the DB row
4. Panel expands to show the **5-step tracker** starting at Step 2 (Configure DNS)

### Configuring DNS

5. User sees required DNS records:
   - **CNAME** (subdomain) or **A** (apex) record pointing to OneNexium infrastructure
   - **TXT** record at `_onenexium-verify.{domain}` with the verification token
6. User adds these records at their DNS provider (Cloudflare, GoDaddy, Namecheap, etc.)
7. User clicks **"I've added these — Verify"**

### Verification

8. Platform queries public DNS (1.1.1.1, 8.8.8.8) for the TXT record
9. If found and matches → status transitions to `verified`
10. If not found or wrong value → `failed` with diagnostic hint

### SSL & Routing (Automatic)

11. After successful verification, the platform automatically calls `register_custom_domain` via MCP
12. AI core requests an ACM certificate (DNS validation)
13. If ACM needs additional DNS validation:
    - SSL CNAME record appears in the UI
    - User adds the CNAME at their DNS provider
    - Polling (every 30s) checks if cert is issued
14. Once cert is `ISSUED`:
    - Certificate attached to ALB listener (SNI)
    - Host-header rule created/updated on ALB
    - Domain transitions to `live`, SSL to `active`
    - `projects.productionUrl` updated to `https://{custom_domain}`

### Live

15. Green banner appears: "Your site is live — SSL active · Serving at https://app.example.com"
16. User can click "Open" to visit their site at the custom domain

---

## 23. Infrastructure Dependencies

| Component | Resource | Details |
|-----------|----------|---------|
| **ALB** | `onenexium-alb` | HTTPS listener at `:443`, ARN in `ALB_HTTPS_LISTENER_ARN` |
| **ACM** | Per-domain certificates | DNS validation, auto-renewal while CNAME exists |
| **ECS** | `onenexium-cluster` | Services named `site-{project_id}` |
| **Target Groups** | `site-{project_id}` | HTTP port 3000, health check on `/` |
| **ECR** | `onenexium/user-apps` | Docker images tagged with project_id |
| **VPC** | `vpc-010645b24f8d5dff1` | Target groups created in this VPC |
| **Cloudflare** | `onenexium.com` zone | DNS for `*.sites.onenexium.com` → ALB/Runtime EIP |
| **Platform EC2** | `i-081b6335b35bfb292` | Runs Next.js app + AI core, public EIP `13.206.23.228` |
| **Runtime EC2** | `i-054b26f20ec8c7658` | Runs Docker containers, public EIP `65.2.94.110` |

---

## 24. Security Considerations

1. **Domain ownership verification:** TXT record verification prevents unauthorized domain claims. The `onx_` prefixed token is cryptographically random (18 bytes = 144 bits of entropy).

2. **Global uniqueness:** The `lower(domain)` unique index prevents two projects from claiming the same domain (case-insensitive).

3. **RBAC enforcement:** Every server function checks access before proceeding. Domain deletion is restricted to project owners.

4. **MCP token security:** Short-lived JWTs (5 min TTL, max 30 min) with project scope (`pid` claim). HS256 signing with `MCP_AUTH_TOKEN` shared secret.

5. **Input sanitization:** Domain input is normalized (lowercase, stripped of protocol/slashes) and validated against a strict regex before any database or DNS operations.

6. **No secret exposure:** Verification tokens are not sensitive (they're meant to be public in DNS). ACM validation records are AWS-internal.

7. **UUID validation:** API routes validate that `projectId` and `domainId` match UUID format before processing, preventing injection.

---

## 25. Troubleshooting

### DNS verification fails immediately

- **Check:** Is the TXT record at `_onenexium-verify.{domain}`, not just `{domain}`?
- **Check:** Does the value match exactly (no quotes, no extra spaces)?
- **Check:** Has DNS propagated? Use `dig TXT _onenexium-verify.app.example.com @1.1.1.1` to test.
- **Note:** Some providers auto-append the domain. If your domain is `example.com` and you enter `_onenexium-verify.example.com` as the full name, the actual record might be `_onenexium-verify.example.com.example.com`. Enter just `_onenexium-verify` in that case.

### SSL certificate stuck in "pending"

- **Check:** Has the ACM DNS validation CNAME been added?
- **Check:** Is the CNAME record correct? Use `dig CNAME _acm-record-name @1.1.1.1`
- **Note:** ACM validation typically takes 5-30 minutes. In rare cases it can take up to 72 hours.
- **Action:** The status endpoint auto-retries provisioning on each poll (30s interval). No manual action needed once DNS is correct.

### Domain shows "failed" after being "verified"

- This means SSL provisioning failed (not DNS verification).
- **Check:** Is the AI core (`MCP_BASE_URL`) reachable from the platform?
- **Check:** Does the AI core have IAM permissions for ACM and ELBv2?
- **Action:** Click "Retry — Go Live" in the UI.

### Domain was live but stopped working

- **Check:** Did ALB IP addresses change? (Apex domains using A records are affected)
- **Check:** Is the ECS service still running? (`aws ecs describe-services --cluster onenexium-cluster --services site-{project_id}`)
- **Check:** Is the ACM certificate still valid? (Auto-renewal requires DNS validation CNAME to remain in place)

### "Domain is already claimed by another project"

- Another project has already registered this domain.
- The domain must be removed from the other project first.
- The unique index on `lower(domain)` enforces this globally.

---

*Document generated from source analysis of `onenexium_platform` and `onenexium-ai-core` codebases.*
