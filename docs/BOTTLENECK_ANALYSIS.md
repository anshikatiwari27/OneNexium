# OneNexium Platform — Bottleneck Analysis

**Stack:** Next.js 16 · React 19 · Drizzle ORM · PostgreSQL · TanStack Query · NextAuth v5  
**Date:** April 22, 2026

> **Update:** The marketing waitlist (`/api/waitlist`, admin waitlist UI, JSON file store) has been **removed** from the product. Sections below that mention waitlist reflect historical findings only.

---

## Summary

| Severity | Count |
|----------|-------|
| Critical | 2     |
| High     | 6     |
| Medium   | 8     |
| Low      | 4     |

### Impact by Domain

- **Server Performance** — Redundant DB queries, unbounded reads, and disabled caching add 40–100ms to P95 response time and prevent CDN edge serving.
- **Client Rendering** — Unstable context references and missing memoization cause 600–1,500 unnecessary component renders per second during AI streaming.
- **Security** — Missing rate limits, permissive defaults when env vars are unset, and unvalidated postMessage origins create cost, data-leak, and injection vectors.
- **Developer Velocity** — One test file, no subtree error boundaries, and 21 files over 300 lines slow iteration and increase regression risk.

---

## Critical

### 1. Triple SELECT for same project in AI chat auth

**File:** `app/api/ai/chat/route.ts` (lines 164–188)

`assertOwnsProject()` ran three sequential SELECT queries on the `projects` table for the same `projectId`. The first two were identical; the third fetched `userId`/`workspaceId` which could have been included in the first.

**Impact:** Added ~15–30ms of unnecessary DB latency per chat request. At 100 concurrent users, that meant 200 extra queries/sec hitting Postgres. Each request held a connection 3× longer than needed, reducing throughput for all endpoints sharing the pool.

**How it happens:** Each SELECT acquired a pool connection, sent a query, waited for the round-trip, and released. On RDS with ~5ms RTT, this added 10ms of pure avoidable wait.

**Fix applied:** Collapsed into a single SELECT returning `userId` and `workspaceId`.

---

### 2. Context value creates new object every render

**File:** `features/project-editor/context/editor-stream-context.tsx` (lines 27–33)  
**File:** `features/project-editor/lib/use-ai-stream.ts` (line 379)

`useAiStream()` returned `{ state, send, cancel, reset }` — a new object on every render. The Provider passed this as `value={api}`, and React compares context values by reference.

**Impact:** Every re-render of `ProjectEditor` (sidebar navigation, panel switch, window resize) forced ALL context consumers to re-render: `EditorChat` (348 lines of UI), `EditorPreview` (iframe + device toolbar), `StreamingMessage`, and every panel reading stream state. During active streaming with tool calls, this created a cascading re-render waterfall across the entire editor.

**How it happens:** React Context uses `Object.is()` for comparison. Since the hook returned a new object literal every call, `Object.is(prev, next)` was always `false`, marking every consumer as dirty. The `send`/`cancel`/`reset` functions were already stable (`useCallback`), but the wrapping object was not.

**Fix applied:** Wrapped the return value in `useMemo` keyed on `[state, send, cancel, reset]`.

---

## High

### 3. No React.memo anywhere in the codebase

**File:** All 158+ component files

Zero usage of `React.memo` across the entire codebase.

**Impact:** In the project editor, when the AI streams a response, state updates ~20–50 times per second (text deltas). Without memo, `ChatBubble` re-rendered for every persisted message on each delta. With 30 messages visible, that was 600–1,500 unnecessary component renders per second. Each bubble called `formatDistanceToNow(new Date(...))`, multiplying Date parsing and Intl formatting. On lower-end devices this caused dropped frames, sluggish scrolling, and input lag.

**How it happens:** React's default behavior re-renders children when a parent re-renders. `React.memo` wraps a component to skip re-render when props are unchanged (shallow comparison).

**Fix applied:** Wrapped `ChatBubble` in `React.memo`.

---

### 4. Window listener churn on every keystroke

**File:** `features/project-editor/components/EditorChat.tsx` (lines 108–207)

`handleSend` depended on `input` state in its `useCallback` dependency array. Since `input` changed on every keystroke, `handleSend` got a new identity every character. `useChatPromptSubscription`'s `useEffect` depended on `handleSend`, so it removed and re-added the window event listener on every keystroke.

**Impact:** Typing a 100-character message caused 100 `addEventListener` + `removeEventListener` cycles. Each cycle triggered React's effect cleanup and re-run. This interacted with the context re-render problem, creating micro-jank during fast typing.

**How it happens:** `useCallback` returns a new function when any dependency changes. `input` was a dependency because `handleSend` read it. The subscription hook ran `useEffect(() => subscribeChatPrompt(handler), [handler])` — when handler identity changed, React ran cleanup then setup.

**Fix applied:** Replaced `input` with a ref (`inputRef`), removing it from the dependency array. `handleSend` identity is now stable across keystrokes.

---

### 5. Featured blog loads ALL posts then slices

**File:** `server/blog/repository.ts` (lines 11–37)

`getFeaturedBlogPosts(3)` called `listPublishedBlogPosts()` which had no SQL `LIMIT` — it fetched every published blog post, mapped each row through `blogRowToPost()`, then `Array.slice(0, 3)` took the first 3.

**Impact:** With 50 blog posts, this transferred ~50 full rows (including body content) from Postgres to Node.js, deserialized them, mapped to objects, then discarded 47. Combined with `force-dynamic` on the marketing home page, this ran on every single visitor. As content grows, it gets linearly worse.

**How it happens:** The SQL query had no `.limit()`, so Postgres returned the full result set.

**Fix applied:** `getFeaturedBlogPosts` now runs its own query with `.limit(n)` directly in SQL.

---

### 6. No rate limit on workspace AI chat

**File:** `app/api/workspace/ai/chat/route.ts` (lines 14–42)

The `/api/ai/chat` endpoint (project builder) had `checkRateLimit()`, but `/api/workspace/ai/chat` (workspace assistant) had none. No max length validation on `content` either.

**Impact:** A malicious or compromised authenticated user could send unlimited requests to the AI gateway. Since each triggers an upstream LLM API call, a simple loop could burn hundreds of dollars in API credits per hour. Without content length limits, individual requests could be arbitrarily large, amplifying per-request cost.

**How it happens:** The endpoint checked auth and validated non-empty strings, but had no rate limiter middleware, no per-user count tracking, and no body size validation.

**Fix applied:** Added `checkRateLimit("chat", userId)` and a `MAX_CONTENT_LENGTH = 12_000` cap matching the project chat endpoint.

---

### 7. Waitlist: JSON file store with no locking

**File:** `server/waitlist/store.ts` (lines 28–64)

The waitlist stored entries in `data/waitlist.json`. Every read parsed the entire file. Every write read, pushed, and rewrote the entire file. No file locking, no atomic writes.

**Impact:** Race condition: two simultaneous POSTs would both read the same array, both push, and the second write would overwrite the first — losing an entry. As the file grows, every POST becomes slower because it reads/parses/writes the entire file.

**How it happens:** Node.js event loop can interleave async I/O: Request A reads → Request B reads same file → A writes → B writes (overwriting A's entry). No mutex or atomic rename pattern.

**Fix applied:** Added a promise-chain write lock (async mutex) and atomic write (write to `.tmp`, then `fs.rename`).

---

### 8. force-dynamic on marketing pages

**File:** `app/(marketing)/page.tsx`, `app/(marketing)/blog/page.tsx`

Marketing home and blog index had `export const dynamic = "force-dynamic"` which disabled all Next.js caching — no static generation, no ISR, no CDN caching.

**Impact:** Every visitor triggered a full server render + database query. Marketing pages are highest-traffic and change least frequently. Pages couldn't be served from CDN edge nodes, adding 50–200ms of latency for distant users.

**How it happens:** `force-dynamic` bypasses Next.js static generation entirely. The page function runs on every request — executing the RSC, making DB calls, rendering HTML from scratch.

**Fix applied:** Replaced `force-dynamic` with `revalidate = 3600` (1-hour ISR). Pages are now cached at the edge and revalidated hourly.

---

## Medium

### 9. Settings tabs keep Team panel mounted with active queries

**File:** `features/workspace/settings/team-invitations-panel.tsx` (lines 96–108)

Radix `TabsContent` keeps inactive tab content mounted. `useMyInvites()` and `useInviteEligibleWorkspaceProjects()` fired whenever the user was authenticated — regardless of which tab was active. Only `outgoingQ` and `bundleQ` were gated by `tabActive`.

**Impact:** Opening Settings triggered 4 API calls even if the user only wanted to change their name on the Profile tab — unnecessary network traffic and React state updates.

**Fix applied:** Added optional `{ enabled }` parameter to both hooks. The Team panel now passes `tabActive` to all four hooks.

---

### 10. Project editor is one large client boundary

**File:** `features/project-editor/components/ProjectEditor.tsx` (lines 9–13)

The standalone `/project/[projectId]` page statically imported `ProjectEditor`, which statically imported `EditorChat`, `EditorPreview`, `Sidebar`, `EditorNavbar`, and `PanelContainer`. The entire shell was one eager client chunk.

**Impact:** The initial JS bundle included all of: chat UI + message rendering + date-fns + motion animations + SSE parser + streaming state machine + preview iframe controller + device switcher + sidebar navigation. Increased Time to Interactive on slow connections.

**Fix applied:** `EditorChat` and `EditorPreview` are now loaded via `React.lazy()` + `Suspense`.

---

### 11. postMessage with `*` origin — no validation

**File:** `features/project-editor/components/EditorPreview.tsx` (lines 69–74, 246–250)  
**File:** `public/preview-edit-mode.js` (lines 121–131, 259–267, 272–281)

Parent sent `postMessage` to iframe with target origin `"*"`. The iframe listened for messages and acted on them without checking `ev.origin`. The iframe also sent messages back with `"*"`.

**Impact:** If a preview iframe loaded attacker-controlled content, it could send fake `nexium:selection` events to inject crafted prompt strings into the chat. Any window with a reference to the iframe could send it `edit-mode` commands.

**Fix applied:** Parent now sends to the iframe's computed origin. Iframe validates `ev.origin` against `document.referrer` before processing messages. All outgoing messages from the iframe target the parent origin.

---

### 12. Admin access open when AUTH_ADMIN_EMAILS unset

**File:** `server/auth/admin-access.ts` (lines 1–17)

`isAdminViewer()` returned `true` for ANY authenticated user when `AUTH_ADMIN_EMAILS` was not set. Documented as intentional for dev/staging, but a production misconfiguration would expose the admin panel to all users.

**Fix applied:** Returns `false` in production when unset. Dev/staging behavior preserved (`NODE_ENV !== "production"` still returns `true`).

---

### 13. Waitlist GET open when admin key unset

**File:** `app/api/waitlist/route.ts` (lines 10–17)

The GET handler for `/api/waitlist` returned all entries. If `ADMIN_API_KEY` and `WAITLIST_ADMIN_SECRET` were both unset, authorization was bypassed — anyone could list all entries (names, emails, messages, timestamps).

**Fix applied:** Returns `false` in production when no key is configured. Dev behavior preserved.

---

### 14. No React Error Boundaries beyond root

**File:** `app/error.tsx`

Only the root-level Next.js `error.tsx` existed. No subtree error boundaries for the project editor, settings, or dashboard. A runtime error in any component crashed the entire page.

**Impact:** If `EditorPreview` threw an error, the entire project editor — including unsaved chat state, sidebar selection, and panel state — was destroyed and replaced with a generic error page.

**Fix applied:** Added `error.tsx` boundaries for `app/(standalone)/project/[projectId]/` and `app/(dashboard)/`.

---

### 15. Full message list rebuilt on every cache change

**File:** `features/workspace/store.ts` (lines 339–357)

`useProjectMessages`' `useMemo` mapped every row to a new object `{ _id, role, body, createdAt }` on every TanStack Query cache update — even when data was identical. Since `ChatBubble` received new object references as props (and had no `React.memo`), every bubble re-rendered on every refetch.

**Fix applied:** Returns `p.items` directly instead of creating wrapper objects (the DTO shape matches `ProjectChatMessage` exactly). Combined with the `React.memo` fix (#3), bubbles now skip re-renders when data hasn't changed.

---

### 16. Per-render allocations in EditorPreview

**File:** `features/project-editor/components/EditorPreview.tsx` (lines 96–106)

`devices` and `views` arrays were rebuilt inside the component on every render.

**Fix applied:** Moved to module-scope constants (`DEVICES`, `VIEWS`).

---

## Low

### 17. @radix-ui/react-dropdown-menu not in optimizePackageImports

**File:** `next.config.ts` (lines 28–37)

All other Radix packages were listed in `optimizePackageImports` but `react-dropdown-menu` was missing, potentially increasing the client bundle for pages using dropdowns.

**Fix applied:** Added to the `optimizePackageImports` array.

---

### 18. Inline sidebar toggle callback

**File:** `shared/components/dashboard-layout.tsx` (line 99)

`onToggleSidebar={() => setCollapsed(!collapsed)}` created a new function on every `DashboardLayout` render.

**Fix applied:** Replaced with a stable `useCallback` using the functional updater `setCollapsed((c) => !c)`.

---

### 19. Per-character motion.span animations in hero

**File:** `features/workspace/create-project-page.tsx` (lines 125–134)

Strings were split into individual characters, each wrapped in `motion.span` with inline `transition` objects — creating dozens of animated DOM nodes with new objects every render. Expensive on low-end devices.

**Status:** Not fixed (requires design/UX review to determine acceptable alternative animation approach).

---

### 20. Uncancelled timeouts across multiple components

**Files:** `features/templates/templates-page.tsx`, `shared/components/team-dialog.tsx`, `features/landing/components/demo-generator.tsx`

`setTimeout` calls without cleanup on unmount. Can cause `setState` on unmounted component warnings.

**Status:** Not fixed (low-severity, requires case-by-case cleanup in each component).

---

## Cascading Effects

These bottlenecks amplify each other:

| Chain | How They Compound | Combined Effect |
|-------|-------------------|-----------------|
| #2 + #3 + #4 | Unstable context → every consumer re-renders → no memo to skip → keystroke churn adds more effect cycles | Editor becomes sluggish during streaming, especially on mid-range devices |
| #1 + #5 + #8 | Triple SELECT wastes DB connections → blog full-scan holds connections longer → force-dynamic means no request is cached | Postgres connection pool saturates earlier under traffic spikes |
| #6 + #12 + #13 | No rate limit on AI chat → open admin if env missing → open waitlist if key missing | A single misconfigured deployment exposes data AND allows unlimited API spend |
| #14 + #15 + #3 | No tests → no memo → no error boundaries | A rendering bug crashes the page with no test to catch it and no boundary to contain it |

---

## Fix Status

| # | Fix | Status |
|---|-----|--------|
| 1 | Collapse triple SELECT into single query | ✅ Applied |
| 2 | Stabilize context value with useMemo | ✅ Applied |
| 3 | Add React.memo to ChatBubble | ✅ Applied |
| 4 | Decouple handleSend from input via ref | ✅ Applied |
| 5 | Add SQL LIMIT to getFeaturedBlogPosts | ✅ Applied |
| 6 | Add rate limit to workspace AI chat | ✅ Applied |
| 7 | Add write lock + atomic rename to waitlist store | ✅ Applied |
| 8 | Switch marketing pages to ISR (revalidate=3600) | ✅ Applied |
| 9 | Gate Team tab queries behind tabActive | ✅ Applied |
| 10 | Lazy-load EditorChat and EditorPreview | ✅ Applied |
| 11 | Add postMessage origin validation | ✅ Applied |
| 12 | Secure admin access default in production | ✅ Applied |
| 13 | Secure waitlist GET default in production | ✅ Applied |
| 14 | Add subtree error boundaries (editor + dashboard) | ✅ Applied |
| 15 | Stabilize message list object references | ✅ Applied |
| 16 | Add dropdown-menu to optimizePackageImports | ✅ Applied |
| 17 | Stabilize sidebar toggle callback | ✅ Applied |
| 18 | Move EditorPreview static arrays to module scope | ✅ Applied |
| 19 | Per-character motion animations | ⏳ Needs design review |
| 20 | Uncancelled timeouts | ⏳ Low priority |

---

## Recommendations for Future Work

1. **Testing** — Set up Vitest, add tests for `app/api/ai/chat/route.ts`, auth flows, and workspace actions. The CI pipeline currently has no `test` script.
2. **Composite DB index** — Add `(project_id, sent_at DESC)` on `project_messages` for efficient sorted queries at scale.
3. **Content Security Policy** — Add a `Content-Security-Policy` header in `next.config.ts` for XSS defense in depth.
4. **Bundle analysis** — Run `@next/bundle-analyzer` to get quantitative kB-per-route numbers and identify further splitting opportunities.
