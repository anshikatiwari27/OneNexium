# Credit-Based Pricing Strategy — Profitability, UX, and Implementation Alignment

This document analyzes **Anthropic Claude API economics** (public list pricing), the current **one-nexium** billing direction documented in [`ADD_CREDITS_AND_PAYMENTS_PLAN.md`](./ADD_CREDITS_AND_PAYMENTS_PLAN.md), and proposes a **credit system** that stays simple for users while protecting margin at scale.

**Related:** [`ADD_CREDITS_AND_PAYMENTS_PLAN.md`](./ADD_CREDITS_AND_PAYMENTS_PLAN.md) (Stripe, ledger, webhook implementation), [`CREDIT_MANAGEMENT_ENGINE.md`](./CREDIT_MANAGEMENT_ENGINE.md) (large-scale engine: metering, settlement, idempotency, operations).

---

## 1. Overview

### 1.1 Summary of the current system (product + codebase)

| Area | Current state |
|------|----------------|
| **User-facing packs** | `dashboard-navbar.tsx` defines one-time packs: **100 @ $5**, **500 @ $20**, **1200 @ $40**, **5000 @ $150** (placeholder checkout; toast only). Effective **~$0.030–$0.050 per credit** depending on pack. |
| **Persistence** | No `credit_balance` / ledger in schema yet; implementation plan recommends **ledger + cached balance** and Stripe Checkout + webhook grants. |
| **Consumption** | Not wired to platform debits in the plan doc; AI paths must **atomically decrement** credits when implemented. |
| **Scope of existing doc** | Strong on **payment safety** (allowlisted `price_id`, idempotent webhook) and **separation** from per-project commerce Stripe keys. Light on **how credits map to model usage**, **margins**, and **tiered plans**. |

### 1.2 Key problems in the current pricing / credits model

1. **No explicit link between credits and COGS** — Pack prices exist without a defined “what is a credit worth in API dollars,” which makes margin unpredictable when you change default models or add Opus/Haiku routes.
2. **Volume discount without a published rule** — Larger packs are cheaper per credit; good for conversion, but without a **floor** tied to cost you can accidentally sell **below COGS** for Opus-heavy or output-heavy workloads.
3. **Implementation plan scopes subscriptions as optional** — Marketing copy references trials/Pro; a **pure PAYG pack** model can diverge from user expectations unless tiers and monthly allowances are defined.
4. **Caching economics ignored** — Prompt cache **writes** cost more than base input; **hits** cost far less. A flat per-request credit would either overcharge cache-friendly users or undercharge if you ignore write-heavy patterns.
5. **No policy for failed calls, retries, or abuse** — Without rules, support cost and double-spend risk rise.
6. **“Credit” ambiguity** — Users interpret credits as “one AI action”; providers bill **tokens**. You need either a **simple mental model** (e.g. “~N typical edits per credit”) backed by honest fine print, or **transparent metered** deductions.

---

## 2. Cost Analysis

### 2.1 API cost baseline (USD per million tokens)

Pricing below matches **Anthropic list pricing** for Claude (base input, cache write tiers, cache hit/refresh, output). Figures are **per 1M tokens** unless noted.

| Model family | Base input | 5m cache write | 1h cache write | Cache hit / refresh | Output |
|--------------|------------|----------------|----------------|----------------------|--------|
| **Opus 4.7 / 4.6 / 4.5** | $5.00 | $6.25 | $10.00 | $0.50 | $25.00 |
| **Opus 4.1 / Opus 4** | $15.00 | $18.75 | $30.00 | $1.50 | $75.00 |
| **Sonnet 4.6 / 4.5 / 4 / 3.7 (deprecated)** | $3.00 | $3.75 | $6.00 | $0.30 | $15.00 |
| **Haiku 4.5** | $1.00 | $1.25 | $2.00 | $0.10 | $5.00 |
| **Haiku 3.5** | $0.80 | $1.00 | $1.60 | $0.08 | $4.00 |
| **Opus 3 (deprecated)** | $15.00 | $18.75 | $30.00 | $1.50 | $75.00 |
| **Haiku 3** | $0.25 | $0.30 | $0.50 | $0.03 | $1.25 |

**Structural facts:**

- **Output is typically ~5× base input** within the same model generation (Sonnet/Opus 4.x families).
- **Cache hits** are ~**10% of base input** — large savings for stable system prompts and reusable context.
- **Cache writes** cost **more** than base input (5m ~1.25× input; 1h ~2× input on Opus 4.x) — aggressive caching of huge prompts without hits can **increase** cost vs. non-cached calls.
- **Spread between cheapest and flagship** is extreme (e.g. Haiku 3 input **$0.25** vs. Opus 4.1 input **$15** = **60×** per token).

### 2.2 Cost per request / per feature (how to think about it)

Providers bill **tokens**, not “features.” For planning, use **reference workloads**:

| Workload pattern | Illustrative token mix | Dominant cost driver |
|------------------|------------------------|----------------------|
| Short chat turn | Low input + low output | Output tokens if replies are long |
| Codegen / refactor | Large input (repo context) + medium output | Input + output; **cache** can dominate if big prompt re-sent |
| Agent loop | Many round-trips | **Sum of all calls**; model tier choice matters more than single-call UX |
| RAG | Retrieved docs in context | Input tokens; cache hits help repeated system + doc blocks |

**Practical rule:** Define an internal **“blended MTok”** or **USD estimate** per product action *from production histograms* (p50/p95 input/output by feature and model). Until then, assume **p95** for pricing safety.

### 2.3 Hidden or scaling costs (beyond token list price)

- **Retries** — Transient 5xx / rate limits can multiply spend if not deduplicated.
- **Tool / JSON overhead** — Structured outputs and tool definitions consume tokens on both sides.
- **Long-context sessions** — Nearing context limits increases input tokens per turn.
- **Operational** — Stripe fees, fraud/chargebacks, support, observability, and finance time.
- **Model drift** — Defaulting users to newer, pricier models without updating credit weights erodes margin.
- **Concurrency** — Bursty usage can hit rate limits; mitigations (queues, backoff) have engineering cost.

---

## 3. Credit System Design

### 3.1 Design principle: one user-facing credit, server-side metering

Keep **one primary balance** (“credits”) in the UI. Internally, convert each completed API billable event into a **deduction** using a **deterministic formula** so margins stay stable without exposing token math to casual users.

**Recommended internal shape (conceptual):**

1. **Record usage** — After a successful model response (or streaming completion), persist: `model_id`, billable token counts (and cache breakdown if available), `request_id`, `feature_key`.
2. **Compute provider USD** — Using your negotiated/list price table (versioned in config).
3. **Apply platform multiplier** — `platform_usd = provider_usd * buffer_factor` (see §5).
4. **Convert to credits** — `credits = ceil(platform_usd / USD_PER_CREDIT)` where `USD_PER_CREDIT` is the **effective revenue per credit** for that user (depends on pack or subscription tier).

*Alternative (even simpler for v1):* fix **USD_PER_CREDIT** to a single reference (e.g. blended retail from your most common pack) and accept slightly different realized margin across packs — still far better than flat per-click pricing with no token tie.

### 3.2 How credits map to API usage

Use a **small set of model tiers** mapped to Anthropic skus (implementation detail hidden from users):

| Tier | Intended use | Example mapping |
|------|----------------|-----------------|
| **Fast** | Cheap checks, classification, short fixes | Haiku 4.5 (or 3.5 if you need lower cost) |
| **Standard** | Default product experience | Sonnet 4.x |
| **Max** | Hard problems, long reasoning (optional toggle) | Opus 4.7 / 4.6 / 4.5 |

**Credit deduction** = function of **metered usage × tier**, not a single fixed number per button click.

### 3.3 Credit deduction logic per feature

| Pattern | Deduction approach |
|---------|---------------------|
| **Chat / codegen (streaming)** | Debit **after** successful completion using actual tokens; show **running estimate** in UI optional. |
| **Pre-flight operations** (title generation, tiny classifiers) | Allow **minimum charge** (e.g. 1 credit) *only if* legally/UX consistent with estimate; still reconcile to actual when possible. |
| **Background jobs** (batch) | Same metering; batch `request_id` for support. |
| **Cached prompts** | If API returns cache read/write breakdown, price **each bucket** with the correct $/MTok; otherwise approximate conservatively (see §5 buffer). |

### 3.4 Dynamic vs fixed credit consumption

| Mode | Pros | Cons |
|------|------|------|
| **Dynamic (token-accurate)** | Fair, margin-safe, scales with model changes | Needs telemetry; slightly harder UX copy |
| **Fixed per action** | Very simple UX | Misaligned with COGS; either you overcharge (churn) or undercharge (Opus/agent loops) |

**Recommendation:** **Dynamic** debits with **optional** “typical cost” hints in the UI (“Most edits use 2–8 credits”). Consider **caps** (max credits per request) to prevent runaway generations from draining accounts in one shot — surface as a product setting for Pro/Enterprise.

---

## 4. Pricing Strategy

### 4.1 Suggested pricing tiers

Align **Free / Basic / Pro / Enterprise** with **monthly included credits**, **model access**, and **overages**. Numbers below are **starting points** — tune using §5 after you have 30–60 days of usage data.

| Tier | Monthly fee (USD) | Included credits / mo | Model access | Overages |
|------|-------------------|-------------------------|--------------|----------|
| **Free** | $0 | **200–400** (trial quality) | Standard only; low rate limits | Purchase packs or upgrade |
| **Basic** | **$19–$29** | **~800–1,500** | Standard; optional Fast | Packs or auto top-up |
| **Pro** | **$49–$79** | **~2,500–5,000** | Standard + **limited** Max | Discounted per-credit overage |
| **Enterprise** | Custom | Custom pool + SLA | All tiers + dedicated limits | Invoice / commit |

**Pay-as-you-go (PAYG) packs** remain valuable for **spiky** users and Free tier top-ups. Your current pack ladder (**$5 → $150**) is reasonable; ensure **smallest pack** is not loss-making on **Max** usage (§5).

### 4.2 Credits allocation per plan

- **Free:** Enough for **real evaluation**, not enough to run **always-on agents** at Sonnet p95 — reduces abuse.
- **Basic/Pro:** Express included credits as **“~X typical sessions”** only if you publish what “typical” means (e.g. median tokens from anonymized aggregates).
- **Enterprise:** Negotiate **annual commit** with **rollover cap** (e.g. up to 1× monthly) to avoid perpetual liability.

### 4.3 Monthly vs PAYG

- **Monthly subscription** — Predictable revenue; include credits that **expire monthly** (or limited rollover) to match Anthropic’s variable COGS.
- **PAYG packs** — Captures overflow; price per credit should be **≥** effective subscription per-credit or users will arbitrage (buy packs only).
- **Hybrid (recommended)** — Subscription for core allowance + **automatic top-up** optional (Stripe) when balance &lt; threshold.

---

## 5. Profit Optimization

### 5.1 Margin calculation strategy

1. **Compute COGS per feature** from real histograms: for each `feature_key`, estimate **p50/p95 provider USD** per invocation.
2. **Target gross margin** before Stripe: commonly **70–85%** for pure API resale SaaS is a starting band; **lower** if you bundle heavy human support or free infra.
3. **Pack-level sanity check:** For each pack,  
   `min_margin = 1 - (p95_COGS_per_credit_sold / effective_price_per_credit)`  
   Ensure **min_margin ≥ your floor** for the **highest-cost tier** you expose in that pack (e.g. if Pro users can use Max, cost the pack against **Max p95**, not Sonnet average).

### 5.2 Safe markup percentage (operational)

- **Token pricing buffer:** Add **10–25%** on top of calculated provider USD before converting to credits to absorb cache metering error, retries, and table changes.
- **Stripe + disputes:** Model **~3% + fixed fee** + small chargeback reserve.
- **Price table versioning:** When Anthropic changes prices, bump a **config version** and adjust `USD_PER_CREDIT` or tier multipliers rather than silently eating margin.

### 5.3 Buffer for unexpected API spikes

- **Per-request credit cap** + user-visible stop (“Continue?”) for expensive operations.
- **Org-level daily spend cap** (Enterprise).
- **Kill switch** to force **Fast** tier globally in emergencies (feature-flag).

---

## 6. User Experience Considerations

### 6.1 Fair usage policy

- Define **rate limits** per tier (requests/minute and concurrent streams).
- Clarify **no multi-account circumvention** for Free pools; optional **verified email / phone** for higher Free limits.
- Reserve right to throttle **automated** or **clearly abusive** patterns.

### 6.2 Transparency in credit usage

- **Ledger entries** with human-readable reasons: `AI: Code edit (Sonnet)`, `AI: Plan (Max)`.
- Show **last N deductions** with timestamp and **optional** “details” (model + approximate tokens).
- Before expensive actions, show **estimated range** when predictable.

### 6.3 Upgrade triggers

- Soft banner at **20% balance**; stronger at **10%**.
- Hard block with **clear CTA** at **0** (avoid silent degradation).
- For Pro: offer **overage** one-click before forcing pack purchase.

---

## 7. Edge Cases & Safeguards

### 7.1 Prevent abuse

- Auth-gated billing; rate limits on checkout creation (already noted in implementation plan).
- **Idempotent** spend keys per `request_id` to prevent double debit on retries.
- Monitor **credit velocity** (grants vs spend) per account; flag anomalies.

### 7.2 Handling failed API calls

- **No debit** if the platform receives **no billable completion** (user-visible error).
- If you **partially** stream then fail, debit **only** if your upstream bills you; otherwise align debit to **provider-confirmed** usage.
- Log failures with correlation IDs for support.

### 7.3 Credit refunds logic

- **Platform fault** (bug causing wrong debit): restore credits via **admin-adjustment** ledger entry with `ref`.
- **User dissatisfaction**: product policy — small **goodwill** grants capped per month.
- **Stripe refunds**: if money returned, **revoke** matching grant via ledger (or block until reconciled); avoid negative balance for paid packs by clamping to **0** and writing off edge cases.

---

## 8. Final Recommended Plan (implementation-ready)

### 8.1 Architecture (aligns with existing implementation doc)

1. **Ledger + `credit_balance`** — All grants and spends append rows; webhook grants stay **idempotent**.
2. **Versioned pricing config** — `model_id` → $/MTok buckets (input, output, cache variants).
3. **Spend pipeline** — On successful AI completion: `usage → USD → buffered USD → credit debit` in one transaction with **balance check**.
4. **Tiers** — Free/Basic/Pro/Enterprise control **included credits**, **Max access**, and **rate limits**; PAYG packs for overflow.

### 8.2 Credit formula (single simple rule)

- Maintain one constant **`RETAIL_USD_PER_CREDIT`** per price list (or per tier if you want precision).
- For each billable event:  
  `credits_to_deduct = ceil( (provider_usd * BUFFER) / RETAIL_USD_PER_CREDIT )`  
  with `BUFFER` in **[1.10, 1.25]** initially.

### 8.3 Pack economics checkpoint (current UI packs)

Current effective **revenue per credit** (approx.): **$0.05, $0.04, $0.033, $0.03** (100 @ $5 through 5000 @ $150). Before launch, **verify** that **Max-tier p95** usage per credit stays **below** these values after `BUFFER` — or restrict **Max** to higher packs / Pro only.

### 8.4 Rollout sequence

1. Ship **metering + ledger spend** in shadow mode (log-only credits).
2. Compare logged **would-be debits** to **pack retail**; tune `BUFFER` and tier defaults.
3. Enable live debits for **paid** users first; then Free tier with small pool.
4. Add **subscription** products in Stripe for Basic/Pro; keep **Checkout** packs for PAYG.

### 8.5 Simplicity guardrails

- **One** visible credit balance.
- **Three** model tiers for UX; map many `model_id`s internally.
- **Dynamic** debit from real usage with a **small** set of multipliers — avoid dozens of SKUs in the UI.

---

## Document control

| Version | Date | Notes |
|---------|------|--------|
| 1.0 | 2026-04-27 | Initial strategy; API figures from public Claude list pricing snapshot. Reconcile with your Anthropic contract if you have custom rates. |
