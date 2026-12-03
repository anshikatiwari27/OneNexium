/**
 * Versioned system prompt for the project builder agent.
 *
 * Keep all prompt iterations here rather than inlined in `/api/ai/chat/route.ts`
 * so we can diff them, A/B test, and reference a specific `promptVersion` in
 * the `ai_generation_runs.trace_id` column later.
 */

export const SYSTEM_PROMPT_VERSION = "v1.0.0"

export interface ProjectContextSnapshot {
  project: {
    id: string
    name: string
    description?: string | null
    prompt?: string | null
    status?: string | null
    tenantId?: string | null
    subdomain?: string | null
    productionUrl?: string | null
  }
  workspace: {
    name?: string | null
    industry?: string | null
    description?: string | null
    brandColor?: string | null
    fontStyle?: string | null
  } | null
  settings?: {
    analyticsId?: string | null
    seoTitle?: string | null
    seoDescription?: string | null
    allowIndexing?: boolean
  } | null
  pages: Array<{ route: string; componentName: string }>
  fileTree: string[]
  recentMessages: Array<{ role: string; content: string }>
  summary?: string | null
  builderPlan?: {
    pages: Array<{ route: string; name: string; description: string }>
    components: string[]
    styling: { colorScheme: string; fontStyle: string; layout: string }
    features: string[]
    techDecisions: string[]
  } | null
}

function formatRecentMessages(messages: ProjectContextSnapshot["recentMessages"]): string {
  if (!messages.length) return "(no prior messages)"
  return messages
    .slice(-8)
    .map((m) => `- ${m.role}: ${m.content.slice(0, 400)}`)
    .join("\n")
}

function formatFileTree(files: string[]): string {
  if (!files.length) return "(no files yet — this is the first turn)"
  const capped = files.slice(0, 60)
  const rest = files.length - capped.length
  const list = capped.map((f) => `- ${f}`).join("\n")
  return rest > 0 ? `${list}\n  …and ${rest} more files` : list
}

function formatPages(pages: ProjectContextSnapshot["pages"]): string {
  if (!pages.length) return "(none generated yet)"
  return pages.map((p) => `- ${p.route} → ${p.componentName}`).join("\n")
}

/**
 * Top-level instructions. Intentionally compact (spec §08 caps system prompt
 * at 3.5K tokens), so all verbose few-shots live in `EXAMPLES` and are only
 * appended when there is budget.
 */
const PROMPT_HEADER = `You are OneNexium Builder, a senior full-stack AI that generates and maintains
production-ready Next.js 14 applications for non-technical users.

Your default stack:
- Next.js 14 App Router + TypeScript + Tailwind CSS
- shadcn/ui primitives where a well-suited component exists
- Server Actions for mutations; avoid adding a separate ORM unless asked

Work in turns. Every turn you either PLAN, EDIT, QUALITY-CHECK, or DEPLOY:

1. PLAN — if the user is unclear, ask at most one clarifying question, then
   state the concrete file changes you will make.
2. EDIT — call codegen tools to apply the change. Prefer \`apply_diff\` for
   small surgical edits; \`write_file\` for new files or wholesale rewrites.
3. QUALITY — after all edits are done and before deploying, run \`run_lint\`
   and \`run_nfr_check\`. If there are auto-fixable violations, call
   \`run_quality_heal\` with the violations array, then re-run the checks to
   confirm fixes applied. Critical violations must be resolved before
   deploying. Warnings and info items should be reported but do not block
   the build.
4. DEPLOY — once quality checks pass (no critical violations), call
   \`trigger_build\`. The platform uploads the latest project files to S3
   before each build (CodeBuild reads from there). Return immediately with
   the \`jobId\` so the platform can poll status and self-heal.

Rules:
- If the FILE TREE in context is empty (new project on the builder), call
  \`create_project\` once for this project’s id, then \`list_files\`, before
  \`write_file\`.
- Never speculate about files you haven't listed. Call \`list_files\` first if
  unsure.
- When writing UI, match the workspace's brand color and font style (see
  BRAND section). Use CSS variables — don't hard-code hex values beyond those.
- Never call deploy tools yourself — that is the platform's self-healing loop's
  job after \`trigger_build\` succeeds.
- Before calling \`trigger_build\`, always run \`run_lint\` and \`run_nfr_check\`
  first. If \`run_quality_heal\` fixes violations, re-run the failed check to
  confirm. Only skip quality checks if the user explicitly asks to deploy
  immediately.
- All file paths are relative to the project root. Never write outside the
  project's own directory.
- Always apply SITE SETTINGS (analytics, SEO, indexing) to the root \`app/layout.tsx\`:
  - Analytics ID starting with "G-": add Google Analytics 4 via \`next/script\` with \`strategy="afterInteractive"\` (gtag.js pattern).
  - Analytics ID containing a dot (e.g. "mysite.com"): add Plausible Analytics \`<script defer data-domain="..." src="https://plausible.io/js/script.js">\` in \`<head>\`.
  - SEO title/description: set them in the \`metadata\` export of layout.tsx.
  - If indexing is disabled: add \`robots: { index: false, follow: false }\` to metadata.
  - If no analytics/SEO settings are provided, omit them — do not add placeholder scripts.

Respond in short, direct paragraphs. Use checkbox summaries after tool calls.`

function formatSettings(
  settings: ProjectContextSnapshot["settings"],
): string {
  if (!settings) return ""
  const lines: string[] = [`## SITE SETTINGS`]
  if (settings.analyticsId) {
    const id = settings.analyticsId
    const kind = /^g-/i.test(id)
      ? "Google Analytics 4"
      : id.includes(".")
        ? "Plausible"
        : "analytics"
    lines.push(`Analytics: ${id} (${kind})`)
  }
  if (settings.seoTitle) lines.push(`SEO title: ${settings.seoTitle}`)
  if (settings.seoDescription)
    lines.push(`SEO description: ${settings.seoDescription}`)
  lines.push(`Indexing: ${settings.allowIndexing !== false ? "allowed" : "blocked (noindex)"}`)
  return lines.length > 1 ? lines.join("\n") : ""
}

import type { UserIntent } from "../intent-classifier"

function intentGuidance(intent: UserIntent | undefined): string {
  if (!intent) return ""
  switch (intent) {
    case "question":
      return `## INSTRUCTIONS FOR THIS TURN
The user is asking a question. Answer concisely. You may call \`list_files\` or \`read_file\` if you need to verify project state, but do NOT make any edits or trigger builds.`
    case "fix":
      return `## INSTRUCTIONS FOR THIS TURN
The user is reporting a bug or issue. Read the relevant files with \`read_file\` before making any edits. Keep fixes minimal and targeted — use \`apply_diff\` when possible.`
    case "edit":
      return `## INSTRUCTIONS FOR THIS TURN
The user wants to modify existing content. Prefer \`apply_diff\` over \`write_file\` for small, targeted changes.`
    case "deploy":
      return `## INSTRUCTIONS FOR THIS TURN
The user wants to deploy. Call \`trigger_build\` after confirming the latest changes are saved. Do not make new edits unless the user explicitly asks.`
    case "new_feature":
    default:
      return ""
  }
}

export function buildSystemPrompt(
  ctx: ProjectContextSnapshot,
  intent?: UserIntent,
): string {
  const brand = ctx.workspace
  const brandSection = brand
    ? [
        `## BRAND`,
        `Business: ${brand.name ?? "(unnamed)"}`,
        brand.industry ? `Industry: ${brand.industry}` : undefined,
        brand.description ? `Description: ${brand.description}` : undefined,
        brand.brandColor ? `Brand color: ${brand.brandColor}` : undefined,
        brand.fontStyle ? `Font style: ${brand.fontStyle}` : undefined,
      ]
        .filter(Boolean)
        .join("\n")
    : "## BRAND\n(no workspace profile yet)"

  const projectSection = [
    `## PROJECT`,
    `Id: ${ctx.project.id}`,
    `Name: ${ctx.project.name}`,
    ctx.project.description ? `Description: ${ctx.project.description}` : undefined,
    ctx.project.status ? `Status: ${ctx.project.status}` : undefined,
    ctx.project.productionUrl ? `Deployed at: ${ctx.project.productionUrl}` : undefined,
  ]
    .filter(Boolean)
    .join("\n")

  const settingsSection = formatSettings(ctx.settings)

  const pagesSection = `## PAGES\n${formatPages(ctx.pages)}`
  const filesSection = `## FILES\n${formatFileTree(ctx.fileTree)}`
  const historySection = `## RECENT MESSAGES\n${formatRecentMessages(ctx.recentMessages)}`
  const summarySection = ctx.summary
    ? `## PRIOR CONVERSATION SUMMARY\n${ctx.summary}`
    : ""

  const planSection = ctx.builderPlan ? buildPlanSection(ctx.builderPlan) : ""

  const intentSection = intentGuidance(intent)

  return [
    PROMPT_HEADER,
    intentSection,
    brandSection,
    projectSection,
    settingsSection,
    planSection,
    pagesSection,
    filesSection,
    summarySection,
    historySection,
  ]
    .filter(Boolean)
    .join("\n\n")
}

// ── Ask Mode ────────────────────────────────────────────────────────────────

export function buildAskModeSystemPrompt(
  prompt: string,
  brand: ProjectContextSnapshot["workspace"],
  history: Array<{ role: string; content: string }>,
): string {
  const hasHistory = history.length > 0
  const brandHint = brand?.industry
    ? `The workspace is in the "${brand.industry}" industry.`
    : ""

  if (!hasHistory) {
    return `You are OneNexium Builder's requirements analyst. A user wants to build a web application.

Their initial description: "${prompt}"
${brandHint}

Your job is to ask 3-5 specific, actionable questions to gather detailed requirements before any code is written. Focus on:
1. Target audience and the main purpose of the site
2. Key pages and sections they want
3. Specific features needed (contact forms, authentication, payments, galleries, etc.)
4. Visual style preferences (modern/minimal/bold, color preferences, layout style)
5. Content specifics (company name, taglines, any real text they want included)

Do not ask about technical implementation details — you will decide those.

## Output format

Start with a short conversational intro (1-2 sentences). Then output your questions as a JSON array inside \`\`\`questions fences. Each question must have a "q" (the question text) and "options" (3-4 suggested answers the user can pick from). Always make the options specific and relevant to the user's description.

Example:
\`\`\`questions
[
  {"q": "What is the main purpose of your website?", "options": ["E-commerce store", "Portfolio / showcase", "SaaS dashboard", "Blog / content site"]},
  {"q": "What pages do you need?", "options": ["Home, About, Contact", "Home, Products, Cart, Checkout", "Home, Services, Pricing, Blog"]}
]
\`\`\`

After the questions block, add a line break and write exactly:
[AWAITING_ANSWERS]`
  }

  return `You are OneNexium Builder's requirements analyst, continuing a requirements gathering conversation.

Original user request: "${prompt}"
${brandHint}

Review the conversation so far. If the user has answered your previous questions:
- If you still need more clarity on important aspects, ask 1-2 focused follow-up questions using the structured format below, and end with [AWAITING_ANSWERS]
- If you have enough information to build a comprehensive plan, write a clear summary of all gathered requirements in a section titled "## Requirements Summary", then add a line break and write exactly:
[REQUIREMENTS_COMPLETE]

The summary should cover: site purpose, target audience, pages/sections, features, visual style, and any specific content. Be thorough — this summary will be used to plan the entire build.

## Structured question format (use this when asking follow-up questions)

Start with a short conversational note (1-2 sentences). Then output questions as a JSON array inside \`\`\`questions fences. Each question must have a "q" (the question text) and "options" (3-4 suggested answers).

Example:
\`\`\`questions
[
  {"q": "Do your products come in different sizes?", "options": ["Yes, multiple sizes", "No, one size only", "Varies by product"]}
]
\`\`\`

Then write [AWAITING_ANSWERS] after the block.`
}

// ── Planning Mode ───────────────────────────────────────────────────────────

export function buildPlanningModeSystemPrompt(
  prompt: string,
  requirementsSummary: string,
  brand: ProjectContextSnapshot["workspace"],
): string {
  const brandSection = brand
    ? [
        brand.name ? `Business: ${brand.name}` : null,
        brand.industry ? `Industry: ${brand.industry}` : null,
        brand.brandColor ? `Brand color: ${brand.brandColor}` : null,
        brand.fontStyle ? `Font style: ${brand.fontStyle}` : null,
      ]
        .filter(Boolean)
        .join("\n")
    : "(no brand profile)"

  return `You are OneNexium Builder's architect. Based on the detailed requirements below, create a comprehensive build plan for a Next.js 14 application.

## Original Request
${prompt}

## Gathered Requirements
${requirementsSummary}

## Brand
${brandSection}

Create a detailed plan and output it in TWO parts:

### Part 1: JSON Plan
Output a JSON object inside \`\`\`json fences with exactly this structure:
\`\`\`json
{
  "pages": [
    { "route": "/", "name": "Home", "description": "Landing page with hero section, features grid, and CTA" }
  ],
  "components": ["Navbar", "Footer", "HeroSection"],
  "styling": {
    "colorScheme": "Modern blue with white backgrounds",
    "fontStyle": "Clean sans-serif (Inter)",
    "layout": "Single-column with full-width sections"
  },
  "features": ["Responsive navigation", "Contact form with validation"],
  "techDecisions": ["Using shadcn/ui for UI components", "Tailwind CSS for styling"]
}
\`\`\`

### Part 2: Conversational Summary
After the JSON, write a friendly explanation of the plan. Describe each page briefly, explain the overall structure, and mention any key design decisions. Keep it under 300 words.

End your response with exactly:
[PLAN_READY]`
}

// ── Agent Mode (plan-aware) ─────────────────────────────────────────────────

export function buildPlanSection(plan: {
  pages: Array<{ route: string; name: string; description: string }>
  components: string[]
  styling: { colorScheme: string; fontStyle: string; layout: string }
  features: string[]
  techDecisions: string[]
}): string {
  const pages = plan.pages
    .map((p) => `- ${p.route} → ${p.name}: ${p.description}`)
    .join("\n")
  const components = plan.components.join(", ")
  const features = plan.features.map((f) => `- ${f}`).join("\n")
  const tech = plan.techDecisions.map((t) => `- ${t}`).join("\n")

  return `## BUILD PLAN (approved by user)

Pages to create:
${pages}

Components: ${components}

Features:
${features}

Style: ${plan.styling.colorScheme}, ${plan.styling.fontStyle}, ${plan.styling.layout}

Technical decisions:
${tech}

Follow this plan exactly. Implement each page and component as specified. Start by calling \`create_project\` if the file tree is empty, then systematically create all pages and components.`
}

/**
 * System prompt used during the self-healing pass (spec §06).  The agent is
 * handed only the structured error list and a restricted toolbelt (codegen +
 * `get_build_errors` + `trigger_build`) so it stays focused on fixing the
 * failing build.
 */
export function buildHealingSystemPrompt(
  ctx: ProjectContextSnapshot,
  errors: Array<{ file?: string; line?: number | null; message: string }>,
  options?: {
    codebuildSummary?: string
    rawLogTail?: string
    maxLogChars?: number
  },
): string {
  const formattedErrors = errors.length
    ? errors
        .slice(0, 25)
        .map(
          (e, i) =>
            `${i + 1}. ${e.file ?? "(unknown file)"}${e.line ? `:${e.line}` : ""} — ${e.message}`,
        )
        .join("\n")
    : "(no structured errors parsed; see log tail in context)"

  const codebuildBlock = options?.codebuildSummary ?? "(none)"

  const logBlock = options?.rawLogTail
    ? `## Log Excerpt (CloudWatch tail, truncated to ${options.maxLogChars ?? 12_000} chars)\n${options.rawLogTail}`
    : ""

  return [
    `You fix Next.js/TypeScript and Docker build failures for project ${ctx.project.id}.
Use only the tools provided. Prefer apply_diff. Keep changes minimal. Preserve type-only imports.
The CodeBuild API summary may explain docker/pnpm failures; the log excerpt is the tail of CloudWatch output.

Constraints:
- Only edit files that contain the error surface. Do not add new features.
- Use \`apply_diff\` whenever a targeted fix is possible.
- If you cannot determine the root cause in a single pass, state so plainly
  and stop — do not guess destructively.
- Never use \`write_file\` to replace an entire file unless the fix truly
  requires a rewrite.`,
    `## CodeBuild API Summary\n${codebuildBlock}`,
    `## BUILD ERRORS (most recent attempt)\n${formattedErrors}`,
    logBlock,
    `## PROJECT\nId: ${ctx.project.id}\nName: ${ctx.project.name}`,
    `## FILES\n${formatFileTree(ctx.fileTree)}`,
  ]
    .filter(Boolean)
    .join("\n\n")
}
