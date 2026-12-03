import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import { relations, sql } from "drizzle-orm"

/**
 * Platform relational model — users, workspace projects, chat, and team collaboration.
 */
export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name"),
  image: text("image"),
  /** Bcrypt hash for email/password accounts; null for OAuth-only rows. */
  passwordHash: text("password_hash"),
  /** Secure tokens for password recovery flow. */
  resetPasswordToken: text("reset_password_token"),
  resetPasswordExpires: timestamp("reset_password_expires", { withTimezone: true }),
  /** Set when the user proves control of the email (link click); required for credentials login. */
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  emailVerificationToken: text("email_verification_token"),
  emailVerificationExpires: timestamp("email_verification_expires", {
    withTimezone: true,
  }),
  hasCompletedOnboarding: boolean("has_completed_onboarding")
    .default(false)
    .notNull(),
  onboardingRole: text("onboarding_role"),
  onboardingGoal: text("onboarding_goal"),
  /**
   * Superuser access to `/admin` and `/api/admin/*` when `true` (e.g. `db:seed-admin`).
   * Complements optional `AUTH_ADMIN_EMAILS` for break-glass or env-based allowlists.
   */
  isPlatformAdmin: boolean("is_platform_admin").default(false).notNull(),
  /**
   * Cached running credit balance — the sum of all settled `credit_tokens.amount`
   * for this user. Mutated only inside the same SQL transaction as a ledger insert
   * (see `server/billing/ledger.ts`) so it stays in lock-step with the ledger.
   * Real-time available credits = `creditBalance - reservedCredits`.
   */
  creditBalance: integer("credit_balance").notNull().default(0),
  /**
   * In-flight hold (sum of `reserved_credits` across `credit_sessions` rows
   * with `status = 'active'`). Pre-flight check at `/api/ai/chat` requires
   * `creditBalance - reservedCredits >= reserveAmount` before creating the
   * session. Released by `settleSession()` in its `finally` block.
   */
  reservedCredits: integer("reserved_credits").notNull().default(0),
  creditBalanceUpdatedAt: timestamp("credit_balance_updated_at", {
    withTimezone: true,
  })
    .defaultNow()
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
},
  (t) => [
    index("users_created_at_idx").on(t.createdAt),
  ],
)

/**
 * Workspace template catalog (`/templates`) — DB-backed starter prompts aligned with
 * `projects.prompt` when a user creates a project from a template (`projects.template_id`).
 */
export const workspaceTemplates = pgTable(
  "workspace_templates",
  {
    id: uuid("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull(),
    category: text("category").notNull(),
    /** Short summary shown on cards and in quick-create UX. */
    prompt: text("prompt").notNull(),
    /**
     * Full builder specification used when starting from this template (create flow
     * prefers this over `prompt`). Markdown-style bullets are fine as plain text.
     */
    detailedPrompt: text("detailed_prompt").notNull().default(""),
    /** Argument to `templatePreviewImageUrl()` — not a full URL in the database. */
    previewAssetKey: text("preview_asset_key").notNull(),
    tags: jsonb("tags").$type<string[]>().notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    isPublished: boolean("is_published").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("workspace_templates_category_idx").on(t.category),
    index("workspace_templates_sort_idx").on(t.sortOrder),
    index("workspace_templates_published_sort_idx").on(t.isPublished, t.sortOrder),
  ],
)

/**
 * Branded business workspace — created during onboarding. A single user may have
 * one or more workspaces, and every project belongs to exactly one workspace.
 * Stores business metadata consumed by the AI intelligence layer when assembling
 * the system prompt for Claude (see `server/ai/context.ts`).
 */
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    industry: text("industry"),
    description: text("description"),
    /** Brand primary color as `#RRGGBB`. Feeds generated app Tailwind tokens. */
    brandColor: text("brand_color"),
    /** Semantic name such as `modern`, `classic`, `playful`. */
    fontStyle: text("font_style"),
    /** S3 key (not public URL). Rendered via `object/{key}` URL helper. */
    logoAssetKey: text("logo_asset_key"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("workspaces_owner_user_id_idx").on(t.ownerUserId),
  ],
)

export const projects = pgTable(
  "projects",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /**
     * Nullable for now to allow backfill of legacy rows; the onboarding flow
     * always sets it for new projects and we run a backfill in migration 0006.
     */
    workspaceId: uuid("workspace_id").references(() => workspaces.id, {
      onDelete: "set null",
    }),
    /** When set, this project was started from `/templates` (see `workspace_templates`). */
    templateId: uuid("template_id").references(() => workspaceTemplates.id, {
      onDelete: "set null",
    }),
    /** Unique tenant key (`t_{nanoid(8)}`) used as the RDS schema name and S3 namespace. */
    tenantId: text("tenant_id").unique(),
    /** Generated `{slug}-{userShort}` subdomain, unique across the runtime fleet. */
    subdomain: text("subdomain").unique(),
    /** Full `https://{subdomain}.sites.onenexium.com` (or `APPS_DOMAIN`) when live. */
    productionUrl: text("production_url"),
    /** Preview URL set after a successful build, before the user publishes. */
    previewUrl: text("preview_url"),
    /** The build job currently deployed to the preview environment. FK enforced in migration. */
    previewBuildJobId: uuid("preview_build_job_id"),
    /** The build job currently deployed to production. FK enforced in migration. */
    liveBuildJobId: uuid("live_build_job_id"),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    prompt: text("prompt").notNull().default(""),
    /**
     * Lifecycle: `generating` (AI writing files) → `building` (docker/codebuild) →
     * `deploying` (container boot + Traefik) → `live` (reachable at productionUrl)
     * → `active` (legacy alias; post-live idle state) → `archived` / `failed`.
     */
    status: text("status").notNull().default("active"),
    visibility: text("visibility").notNull().default("private"), // public | private
    /** Three-mode pipeline: asking | ask_complete | planning | plan_complete | building | done. Null for legacy projects. */
    builderMode: text("builder_mode"),
    /** Accumulated requirements (Ask Mode) and structured plan (Planning Mode). */
    builderContext: jsonb("builder_context").$type<{
      questions?: Array<{ question: string; answer: string }>
      requirementsSummary?: string
      plan?: {
        pages: Array<{ route: string; name: string; description: string }>
        components: string[]
        styling: { colorScheme: string; fontStyle: string; layout: string }
        features: string[]
        techDecisions: string[]
      }
    }>(),
    lastEditedAt: timestamp("last_edited_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("projects_user_id_idx").on(t.userId),
    index("projects_template_id_idx").on(t.templateId),
    index("projects_workspace_id_idx").on(t.workspaceId),
    index("projects_status_idx").on(t.status),
    index("projects_user_edited_idx").on(t.userId, t.lastEditedAt, t.id),
  ],
)

export const projectMessages = pgTable(
  "project_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    /** Structured tool chips, attachments, healing events. Never contains PII. */
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    /** Claude-reported tokens for this turn (for observability only). */
    tokenCount: integer("token_count"),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("project_messages_project_id_idx").on(t.projectId),
    index("project_messages_cursor_idx").on(t.projectId, t.sentAt, t.id),
  ],
)

/**
 * Logical "pages" the AI has generated so context assembly can explain what
 * the current app layout looks like without scanning S3 every turn.
 */
export const projectPages = pgTable(
  "project_pages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** App router route pattern e.g. `/`, `/pricing`, `/blog/[slug]`. */
    route: text("route").notNull(),
    /** React component name as written in `app/**\/page.tsx`. */
    componentName: text("component_name").notNull(),
    /** Human-readable title shown in the Pages panel; falls back to route when null. */
    title: text("title"),
    /** Default true — pages hidden from the nav when false. */
    isPublished: boolean("is_published").notNull().default(true),
    /** Optional per-page SEO overrides (title/description/og image key). */
    seoMeta: jsonb("seo_meta").$type<{
      title?: string
      description?: string
      ogImageKey?: string
      allowIndexing?: boolean
    }>(),
    lastGeneratedAt: timestamp("last_generated_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("project_pages_project_id_idx").on(t.projectId),
    uniqueIndex("project_pages_project_route_unique").on(t.projectId, t.route),
  ],
)

/**
 * Build/deploy attempts — one row per `trigger_build` call plus any self-heal retries.
 * Used by the platform's self-healing loop (`server/ai/self-healing.ts`) and by the UI's
 * LiveUrlCard to show progress to the user.
 */
export const buildJobs = pgTable(
  "build_jobs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** queued | building | succeeded | failed | healing */
    status: text("status").notNull().default("queued"),
    /** Attempt index, starting at 1. `attempt > 1` implies a self-heal retry. */
    attempt: integer("attempt").notNull().default(1),
    /** Image tag (e.g. git sha or `{tenantId}-{timestamp}`) if the build produced an image. */
    imageTag: text("image_tag"),
    /** Full `{ecr}/{repo}:{tag}` once pushed. */
    imageUri: text("image_uri"),
    /** preview | production — tracks where this build is deployed. */
    environment: text("environment").notNull().default("preview"),
    /** When this build was promoted to production. */
    publishedAt: timestamp("published_at", { withTimezone: true }),
    /** Structured error payload written by `get_build_errors`. */
    errorPayload: jsonb("error_payload").$type<Record<string, unknown>>(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("build_jobs_project_id_idx").on(t.projectId),
    index("build_jobs_status_idx").on(t.status),
    index("build_jobs_started_at_idx").on(t.startedAt),
  ],
)

/**
 * Observability row per Claude round-trip (a "run" is one user turn, including all
 * tool_use cycles and any self-heal retries). Feeds Langfuse / billing dashboards.
 */
export const aiGenerationRuns = pgTable(
  "ai_generation_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Model id actually used (e.g. `claude-opus-4-1`). */
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    /** Computed cents for quick billing aggregates. */
    totalCostCents: integer("total_cost_cents").notNull().default(0),
    /** Per-tool summary: [{ name, ok, durationMs }]. */
    toolCallsJson: jsonb("tool_calls_json").$type<Array<Record<string, unknown>>>(),
    durationMs: integer("duration_ms").notNull().default(0),
    /** running | succeeded | failed | rate_limited */
    status: text("status").notNull().default("running"),
    /** Langfuse trace id if observability is enabled. */
    traceId: text("trace_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ai_generation_runs_project_id_idx").on(t.projectId),
    index("ai_generation_runs_user_id_idx").on(t.userId),
    index("ai_generation_runs_created_at_idx").on(t.createdAt),
  ],
)

export const aiChats = pgTable(
  "ai_chats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("AI Assistant"),
    lastMessageAt: timestamp("last_message_at", { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index("ai_chats_user_id_idx").on(t.userId)],
)

export const aiChatMessages = pgTable(
  "ai_chat_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => aiChats.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // user | assistant
    content: text("content").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("ai_chat_messages_chat_id_idx").on(t.chatId),
    index("ai_chat_messages_cursor_idx").on(t.chatId, t.sentAt, t.id),
  ],
)

/**
 * Files uploaded to a project (images, videos, docs, fonts). The binary lives in
 * S3 under `user-projects/{projectId}/assets/{id}-{name}`; this row is the index
 * used by the Assets panel and the AI when it references media.
 */
export const projectAssets = pgTable(
  "project_assets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** Canonical S3 key used by the preview + published tenant app. */
    s3Key: text("s3_key").notNull(),
    name: text("name").notNull(),
    contentType: text("content_type").notNull(),
    bytes: integer("bytes").notNull().default(0),
    /** Coarse grouping for the panel: image | video | doc | font | other. */
    kind: text("kind").notNull().default("other"),
    uploadedBy: uuid("uploaded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("project_assets_project_id_idx").on(t.projectId),
    index("project_assets_project_created_idx").on(t.projectId, t.createdAt),
  ],
)

/**
 * Metadata-only index of project secrets. Values live in AWS Secrets Manager
 * under `{AWS_PROJECT_SECRETS_PREFIX}/{projectId}/{key}` and are referenced by
 * `secretManagerId`. Used by the AI so it knows which env vars exist without
 * leaking the values into the chat transcript.
 */
export const projectSecrets = pgTable(
  "project_secrets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    secretManagerId: text("secret_manager_id"),
    /** `server` (never exposed to the browser) | `client` (injected as NEXT_PUBLIC_*). */
    scope: text("scope").notNull().default("server"),
    lastRotatedAt: timestamp("last_rotated_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("project_secrets_project_key_unique").on(t.projectId, t.key),
    index("project_secrets_project_id_idx").on(t.projectId),
  ],
)

/**
 * Custom domains attached to a deployed project + DNS/SSL verification state.
 * Domains move through pending → verifying → verified → live (or `failed`).
 */
export const projectDomains = pgTable(
  "project_domains",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    /** pending | verifying | verified | live | failed */
    status: text("status").notNull().default("pending"),
    /** none | pending | active | failed */
    sslStatus: text("ssl_status").notNull().default("none"),
    /** ACM DNS validation CNAME record name (hostname), when ssl_status is pending. */
    sslValidationName: text("ssl_validation_name"),
    /** ACM DNS validation CNAME target value. Cleared when SSL is active or failed. */
    sslValidationValue: text("ssl_validation_value"),
    /** Random token the user puts in a TXT record to prove ownership. */
    verificationToken: text("verification_token").notNull(),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    /**
     * Keep in sync with migration `0007_project_panels.sql`:
     * unique index on `lower(domain)` for case-insensitive global ownership.
     */
    uniqueIndex("project_domains_domain_unique").on(sql`lower(${t.domain})`),
    index("project_domains_project_id_idx").on(t.projectId),
    index("project_domains_status_idx").on(t.status),
  ],
)

/**
 * Per-project commerce configuration. The platform never processes payments
 * directly — these flags are read by the AI-generated tenant app at runtime.
 */
export const projectCommerceSettings = pgTable("project_commerce_settings", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(false),
  currency: text("currency").notNull().default("USD"),
  /** Reference to a row in `project_secrets` (by `key`). Not the actual key. */
  stripePublishableKeyRef: text("stripe_publishable_key_ref"),
  stripeSecretKeyRef: text("stripe_secret_key_ref"),
  provider: text("provider").notNull().default("stripe"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Per-project end-user auth flags. Stored so the AI codegen knows which
 * provider buttons to wire up in the generated tenant app.
 */
export const projectAuthSettings = pgTable("project_auth_settings", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  enabled: boolean("enabled").notNull().default(false),
  providers: jsonb("providers").$type<{
    google?: boolean
    github?: boolean
    email?: boolean
    magicLink?: boolean
  }>(),
  emailFromDomain: text("email_from_domain"),
  allowSignup: boolean("allow_signup").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Project-level settings (SEO, visibility, analytics). Complements the
 * (workspace-level) `workspaces` branding with per-project overrides.
 */
export const projectSettings = pgTable("project_settings", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  description: text("description"),
  /** public | private | unlisted — controls search engines + share links. */
  appVisibility: text("app_visibility").notNull().default("private"),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  /** S3 key for og:image. */
  ogImageKey: text("og_image_key"),
  analyticsId: text("analytics_id"),
  allowIndexing: boolean("allow_indexing").notNull().default(true),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
})

/**
 * Per-project branding overrides; falls back to the parent workspace.
 */
export const projectBranding = pgTable("project_branding", {
  projectId: uuid("project_id")
    .primaryKey()
    .references(() => projects.id, { onDelete: "cascade" }),
  primaryColor: text("primary_color"),
  secondaryColor: text("secondary_color"),
  accentColor: text("accent_color"),
  fontFamily: text("font_family"),
  logoAssetKey: text("logo_asset_key"),
  faviconAssetKey: text("favicon_asset_key"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
})

export const teamMembers = pgTable(
  "team_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // editor | viewer (owner is implicit via projects.user_id)
    invitedBy: uuid("invited_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("team_members_project_user_unique").on(t.projectId, t.userId),
    index("team_members_user_id_idx").on(t.userId),
  ],
)

export const teamInvites = pgTable(
  "team_invites",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role").notNull(), // editor | viewer
    invitedBy: uuid("invited_by")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("pending"), // pending | accepted | declined
    invitedAt: timestamp("invited_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("team_invites_project_id_idx").on(t.projectId),
    index("team_invites_email_idx").on(t.email),
    index("team_invites_invited_by_idx").on(t.invitedBy),
  ],
)

/**
 * Marketing blog — public editorial content (read by `/blog` and home teaser).
 * Seed sample rows with `pnpm db:seed-blog` after migrations.
 */
export const blogPosts = pgTable(
  "blog_posts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    excerpt: text("excerpt").notNull(),
    category: text("category").notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    readMinutes: integer("read_minutes").notNull().default(5),
    authorName: text("author_name").notNull(),
    authorRole: text("author_role").notNull(),
    authorImageUrl: text("author_image_url"),
    /**
     * Hero / title image: `https://…` or site path `/…` (e.g. file in `public/`).
     * Rendered on article header, index cards, and JSON-LD when set.
     */
    coverImageUrl: text("cover_image_url"),
    /**
     * Rich article body (sanitized HTML). When non-empty, marketing pages render this
     * instead of `sections` (legacy structured JSON).
     */
    contentHtml: text("content_html"),
    /** Structured article body — `{ type: 'paragraph' | 'h2' | 'quote', text }[]` */
    sections: jsonb("sections").notNull(),
    status: text("status").notNull().default("published"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("blog_posts_slug_unique").on(t.slug),
    index("blog_posts_published_at_idx").on(t.publishedAt),
    index("blog_posts_status_published_at_idx").on(t.status, t.publishedAt),
    index("blog_posts_category_idx").on(t.category),
  ],
)

export type FormFieldDef = {
  id: string
  type: "text" | "email" | "tel" | "textarea" | "select" | "file" | "url"
  label: string
  placeholder?: string | undefined
  required: boolean
  options?: string[] | undefined
}

export const formTemplates = pgTable(
  "form_templates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: text("name").notNull(),
    description: text("description").notNull().default(""),
    fields: jsonb("fields").$type<FormFieldDef[]>().notNull(),
    status: text("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("form_templates_status_idx").on(t.status),
  ],
)

export const careerPostings = pgTable(
  "career_postings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    department: text("department").notNull(),
    location: text("location").notNull(),
    type: text("type").notNull(),
    experience: text("experience").notNull(),
    salaryRange: text("salary_range"),
    description: text("description").notNull(),
    contentHtml: text("content_html").notNull().default(""),
    applyUrl: text("apply_url"),
    formTemplateId: uuid("form_template_id").references(() => formTemplates.id, {
      onDelete: "set null",
    }),
    status: text("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("career_postings_slug_unique").on(t.slug),
    index("career_postings_status_published_at_idx").on(t.status, t.publishedAt),
    index("career_postings_department_idx").on(t.department),
  ],
)

export const formSubmissions = pgTable(
  "form_submissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    formTemplateId: uuid("form_template_id")
      .notNull()
      .references(() => formTemplates.id, { onDelete: "cascade" }),
    careerPostingId: uuid("career_posting_id").references(() => careerPostings.id, {
      onDelete: "set null",
    }),
    data: jsonb("data").$type<Record<string, string>>().notNull(),
    submitterEmail: text("submitter_email"),
    submitterName: text("submitter_name"),
    status: text("status").notNull().default("new"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("form_submissions_form_template_id_idx").on(t.formTemplateId),
    index("form_submissions_career_posting_id_idx").on(t.careerPostingId),
    index("form_submissions_status_idx").on(t.status),
    index("form_submissions_created_at_idx").on(t.createdAt),
  ],
)

export const platformSettings = pgTable("platform_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
})

/**
 * Credit Management Engine — append-only ledger of every settled credit
 * movement (purchase / usage / refund / bonus / expiry / adjustment).
 *
 * Rows are NEVER updated for accounting changes (only `status` may transition
 * from `active` → `expired` / `refunded` / `reversed`). Corrections are
 * always **new rows**. The cached balance lives on `users.credit_balance`
 * and is mutated atomically with the insert here (`server/billing/ledger.ts`).
 *
 * Invariants:
 *   - `amount > 0` for inflows; `amount < 0` for outflows.
 *   - `(user_id, idempotency_key)` is unique → safe to retry every writer
 *     (Stripe webhook delivery, AI run retry, settle finally block).
 *   - `users.credit_balance` never goes negative (SQL guard in ledger.ts).
 */
export const creditTokens = pgTable(
  "credit_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /**
     * `purchase` · `usage` · `refund` · `bonus` · `promotional` · `referral` ·
     * `subscription_grant` · `adjustment` · `expiry`. Stored as text for
     * forward-compat (new sources can be added without DDL).
     */
    transactionType: text("transaction_type")
      .$type<CreditTransactionType>()
      .notNull(),
    /**
     * `paid` · `promotional` · `referral` · `subscription` · `admin` · `system`.
     */
    source: text("source").$type<CreditSource>().notNull().default("system"),
    /** Signed integer. Positive = credits IN, negative = credits OUT. */
    amount: integer("amount").notNull(),
    /** `users.credit_balance` immediately after this transaction committed. */
    balanceAfter: integer("balance_after").notNull(),
    /** `active` | `expired` | `refunded` | `pending` | `reversed`. */
    status: text("status").$type<CreditTokenStatus>().notNull().default("active"),
    /** When this credit pack expires (if applicable). Drives the expiry sweep. */
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    /**
     * Conventional shapes:
     *   - `purchase:stripe_evt:{event.id}`
     *   - `usage:session:{sessionId}`
     *   - `refund:{originalTransactionId}`
     *   - `bonus:signup:{userId}`
     *   - `admin:{ticketId}`
     */
    idempotencyKey: text("idempotency_key").notNull(),
    /** External / human-meaningful id (Stripe session, AI session, ticket). */
    referenceId: text("reference_id"),
    description: text("description"),
    metadata: jsonb("metadata").$type<{
      stripeEventId?: string
      stripeSessionId?: string
      stripeChargeId?: string
      priceId?: string
      runId?: string
      sessionId?: string
      model?: string
      featureKey?: string
      pricingVersion?: number
      traceId?: string
      originalTransactionId?: string
      adminUserId?: string
      reasonText?: string
      packId?: string
      currency?: string
      chargedUsdCents?: number
      [key: string]: unknown
    }>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("credit_tokens_user_idem_unique").on(t.userId, t.idempotencyKey),
    index("credit_tokens_user_id_idx").on(t.userId),
    index("credit_tokens_created_at_idx").on(t.createdAt),
    index("credit_tokens_user_created_idx").on(t.userId, t.createdAt),
    index("credit_tokens_user_status_idx").on(t.userId, t.status),
    index("credit_tokens_type_created_idx").on(t.transactionType, t.createdAt),
    index("credit_tokens_expiry_sweep_idx").on(t.status, t.expiresAt),
  ],
)

/**
 * Credit Management Engine — in-flight reservation lifecycle (the "CREDITS"
 * and "AI SESSION" lanes of the workflow).
 *
 * One row per AI session. Created by `reserveSession()` after the FOR-UPDATE
 * pre-flight check, updated mid-stream by the every-100-tokens BPE counter,
 * and finalized by `settleSession()` in the `finally` block (which writes a
 * `credit_tokens` row + releases the hold on `users.reserved_credits`).
 *
 * Status transitions:
 *   active → settled  (stream completed normally)
 *   active → aborted  (CREDIT_EXHAUSTED, client disconnect, provider error)
 *   active → expired  (stuck-session sweep — safety net for crashed workers)
 */
export const creditSessions = pgTable(
  "credit_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    featureKey: text("feature_key").notNull(),
    modelId: text("model_id").notNull(),
    /** Hold placed on `users.reserved_credits` when this session was created. */
    reservedCredits: integer("reserved_credits").notNull(),
    /** Live mid-stream counter (updated by the every-100-tokens loop). */
    usedCredits: integer("used_credits").notNull().default(0),
    /** Final actual debit. NULL until `settleSession()` runs. */
    settledCredits: integer("settled_credits"),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    cacheReadTokens: integer("cache_read_tokens").notNull().default(0),
    cacheWriteTokens: integer("cache_write_tokens").notNull().default(0),
    /** `active` | `settled` | `aborted` | `expired`. */
    status: text("status").$type<CreditSessionStatus>().notNull().default("active"),
    /** `credit_exhausted` | `client_disconnect` | `provider_error` | `expired`. */
    abortReason: text("abort_reason").$type<CreditAbortReason>(),
    /** Conventional shape: `ai_run:{runId}` — keeps reservations idempotent per run. */
    idempotencyKey: text("idempotency_key").notNull(),
    aiRunId: uuid("ai_run_id").references(() => aiGenerationRuns.id, {
      onDelete: "set null",
    }),
    traceId: text("trace_id"),
    metadata: jsonb("metadata").$type<{
      pricingVersion?: number
      reservationModel?: "max_tokens" | "p95" | "fixed"
      bufferBps?: number
      [key: string]: unknown
    }>(),
    startedAt: timestamp("started_at", { withTimezone: true }).defaultNow().notNull(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    /** Safety: stuck-session sweep flips `active` rows past this to `expired`. */
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex("credit_sessions_user_idem_unique").on(t.userId, t.idempotencyKey),
    index("credit_sessions_user_status_idx").on(t.userId, t.status),
    index("credit_sessions_status_started_idx").on(t.status, t.startedAt),
    index("credit_sessions_expiry_sweep_idx").on(t.status, t.expiresAt),
  ],
)

// ---------------------------------------------------------------------------
// Drizzle relations — enables `db.query.*.findMany({ with: { … } })` API.
// ---------------------------------------------------------------------------

export const usersRelations = relations(users, ({ many }) => ({
  workspaces: many(workspaces),
  projects: many(projects),
  aiChats: many(aiChats),
  aiGenerationRuns: many(aiGenerationRuns),
  teamMemberships: many(teamMembers, { relationName: "teamMemberUser" }),
  teamInvitations: many(teamMembers, { relationName: "teamMemberInviter" }),
  creditTokens: many(creditTokens),
  creditSessions: many(creditSessions),
}))

export const workspacesRelations = relations(workspaces, ({ one, many }) => ({
  owner: one(users, { fields: [workspaces.ownerUserId], references: [users.id] }),
  projects: many(projects),
}))

export const workspaceTemplatesRelations = relations(workspaceTemplates, ({ many }) => ({
  projects: many(projects),
}))

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, { fields: [projects.userId], references: [users.id] }),
  workspace: one(workspaces, { fields: [projects.workspaceId], references: [workspaces.id] }),
  template: one(workspaceTemplates, { fields: [projects.templateId], references: [workspaceTemplates.id] }),
  messages: many(projectMessages),
  pages: many(projectPages),
  buildJobs: many(buildJobs),
  aiGenerationRuns: many(aiGenerationRuns),
  assets: many(projectAssets),
  secrets: many(projectSecrets),
  domains: many(projectDomains),
  teamMembers: many(teamMembers),
  teamInvites: many(teamInvites),
}))

export const projectMessagesRelations = relations(projectMessages, ({ one }) => ({
  project: one(projects, { fields: [projectMessages.projectId], references: [projects.id] }),
}))

export const projectPagesRelations = relations(projectPages, ({ one }) => ({
  project: one(projects, { fields: [projectPages.projectId], references: [projects.id] }),
}))

export const buildJobsRelations = relations(buildJobs, ({ one }) => ({
  project: one(projects, { fields: [buildJobs.projectId], references: [projects.id] }),
}))

export const aiGenerationRunsRelations = relations(aiGenerationRuns, ({ one }) => ({
  project: one(projects, { fields: [aiGenerationRuns.projectId], references: [projects.id] }),
  user: one(users, { fields: [aiGenerationRuns.userId], references: [users.id] }),
}))

export const aiChatsRelations = relations(aiChats, ({ one, many }) => ({
  user: one(users, { fields: [aiChats.userId], references: [users.id] }),
  messages: many(aiChatMessages),
}))

export const aiChatMessagesRelations = relations(aiChatMessages, ({ one }) => ({
  chat: one(aiChats, { fields: [aiChatMessages.chatId], references: [aiChats.id] }),
}))

export const projectAssetsRelations = relations(projectAssets, ({ one }) => ({
  project: one(projects, { fields: [projectAssets.projectId], references: [projects.id] }),
  uploader: one(users, { fields: [projectAssets.uploadedBy], references: [users.id], relationName: "assetUploader" }),
}))

export const projectSecretsRelations = relations(projectSecrets, ({ one }) => ({
  project: one(projects, { fields: [projectSecrets.projectId], references: [projects.id] }),
}))

export const projectDomainsRelations = relations(projectDomains, ({ one }) => ({
  project: one(projects, { fields: [projectDomains.projectId], references: [projects.id] }),
}))

export const projectCommerceSettingsRelations = relations(projectCommerceSettings, ({ one }) => ({
  project: one(projects, { fields: [projectCommerceSettings.projectId], references: [projects.id] }),
}))

export const projectAuthSettingsRelations = relations(projectAuthSettings, ({ one }) => ({
  project: one(projects, { fields: [projectAuthSettings.projectId], references: [projects.id] }),
}))

export const projectSettingsRelations = relations(projectSettings, ({ one }) => ({
  project: one(projects, { fields: [projectSettings.projectId], references: [projects.id] }),
}))

export const projectBrandingRelations = relations(projectBranding, ({ one }) => ({
  project: one(projects, { fields: [projectBranding.projectId], references: [projects.id] }),
}))

export const teamMembersRelations = relations(teamMembers, ({ one }) => ({
  project: one(projects, { fields: [teamMembers.projectId], references: [projects.id] }),
  user: one(users, { fields: [teamMembers.userId], references: [users.id], relationName: "teamMemberUser" }),
  inviter: one(users, { fields: [teamMembers.invitedBy], references: [users.id], relationName: "teamMemberInviter" }),
}))

export const teamInvitesRelations = relations(teamInvites, ({ one }) => ({
  project: one(projects, { fields: [teamInvites.projectId], references: [projects.id] }),
  inviter: one(users, { fields: [teamInvites.invitedBy], references: [users.id], relationName: "teamInviteInviter" }),
}))

export const blogPostsRelations = relations(blogPosts, () => ({}))

export const careerPostingsRelations = relations(careerPostings, ({ one, many }) => ({
  formTemplate: one(formTemplates, { fields: [careerPostings.formTemplateId], references: [formTemplates.id] }),
  submissions: many(formSubmissions),
}))

export const formTemplatesRelations = relations(formTemplates, ({ many }) => ({
  submissions: many(formSubmissions),
  careerPostings: many(careerPostings),
}))

export const formSubmissionsRelations = relations(formSubmissions, ({ one }) => ({
  formTemplate: one(formTemplates, { fields: [formSubmissions.formTemplateId], references: [formTemplates.id] }),
  careerPosting: one(careerPostings, { fields: [formSubmissions.careerPostingId], references: [careerPostings.id] }),
}))

export const platformSettingsRelations = relations(platformSettings, ({ one }) => ({
  updatedByUser: one(users, { fields: [platformSettings.updatedBy], references: [users.id] }),
}))

export const creditTokensRelations = relations(creditTokens, ({ one }) => ({
  user: one(users, { fields: [creditTokens.userId], references: [users.id] }),
}))

export const creditSessionsRelations = relations(creditSessions, ({ one }) => ({
  user: one(users, { fields: [creditSessions.userId], references: [users.id] }),
  aiRun: one(aiGenerationRuns, {
    fields: [creditSessions.aiRunId],
    references: [aiGenerationRuns.id],
  }),
}))

export type UserRow = typeof users.$inferSelect
export type NewUserRow = typeof users.$inferInsert
export type WorkspaceTemplateRow = typeof workspaceTemplates.$inferSelect
export type NewWorkspaceTemplateRow = typeof workspaceTemplates.$inferInsert
export type WorkspaceRow = typeof workspaces.$inferSelect
export type NewWorkspaceRow = typeof workspaces.$inferInsert
export type ProjectRow = typeof projects.$inferSelect
export type NewProjectRow = typeof projects.$inferInsert
export type ProjectMessageRow = typeof projectMessages.$inferSelect
export type NewProjectMessageRow = typeof projectMessages.$inferInsert
export type ProjectPageRow = typeof projectPages.$inferSelect
export type NewProjectPageRow = typeof projectPages.$inferInsert
export type BuildJobRow = typeof buildJobs.$inferSelect
export type NewBuildJobRow = typeof buildJobs.$inferInsert
export type AiGenerationRunRow = typeof aiGenerationRuns.$inferSelect
export type NewAiGenerationRunRow = typeof aiGenerationRuns.$inferInsert
export type AiChatRow = typeof aiChats.$inferSelect
export type AiChatMessageRow = typeof aiChatMessages.$inferSelect
export type TeamMemberRow = typeof teamMembers.$inferSelect
export type TeamInviteRow = typeof teamInvites.$inferSelect
export type BlogPostRow = typeof blogPosts.$inferSelect
export type NewBlogPostRow = typeof blogPosts.$inferInsert
export type ProjectAssetRow = typeof projectAssets.$inferSelect
export type NewProjectAssetRow = typeof projectAssets.$inferInsert
export type ProjectSecretRow = typeof projectSecrets.$inferSelect
export type NewProjectSecretRow = typeof projectSecrets.$inferInsert
export type ProjectDomainRow = typeof projectDomains.$inferSelect
export type NewProjectDomainRow = typeof projectDomains.$inferInsert
export type ProjectCommerceSettingsRow = typeof projectCommerceSettings.$inferSelect
export type NewProjectCommerceSettingsRow = typeof projectCommerceSettings.$inferInsert
export type ProjectAuthSettingsRow = typeof projectAuthSettings.$inferSelect
export type NewProjectAuthSettingsRow = typeof projectAuthSettings.$inferInsert
export type ProjectSettingsRow = typeof projectSettings.$inferSelect
export type NewProjectSettingsRow = typeof projectSettings.$inferInsert
export type ProjectBrandingRow = typeof projectBranding.$inferSelect
export type NewProjectBrandingRow = typeof projectBranding.$inferInsert
export type CareerPostingRow = typeof careerPostings.$inferSelect
export type NewCareerPostingRow = typeof careerPostings.$inferInsert
export type FormTemplateRow = typeof formTemplates.$inferSelect
export type NewFormTemplateRow = typeof formTemplates.$inferInsert
export type FormSubmissionRow = typeof formSubmissions.$inferSelect
export type NewFormSubmissionRow = typeof formSubmissions.$inferInsert
export type CreditTokenRow = typeof creditTokens.$inferSelect
export type NewCreditTokenRow = typeof creditTokens.$inferInsert
export type CreditSessionRow = typeof creditSessions.$inferSelect
export type NewCreditSessionRow = typeof creditSessions.$inferInsert

/** Allowed values for `credit_tokens.transaction_type`. Kept in sync with the service layer. */
export const CREDIT_TRANSACTION_TYPES = [
  "purchase",
  "usage",
  "refund",
  "bonus",
  "promotional",
  "referral",
  "subscription_grant",
  "adjustment",
  "expiry",
] as const
export type CreditTransactionType = (typeof CREDIT_TRANSACTION_TYPES)[number]

/** Allowed values for `credit_tokens.source`. */
export const CREDIT_SOURCES = [
  "paid",
  "promotional",
  "referral",
  "subscription",
  "admin",
  "system",
] as const
export type CreditSource = (typeof CREDIT_SOURCES)[number]

/** Allowed values for `credit_tokens.status`. */
export const CREDIT_TOKEN_STATUSES = [
  "active",
  "expired",
  "refunded",
  "pending",
  "reversed",
] as const
export type CreditTokenStatus = (typeof CREDIT_TOKEN_STATUSES)[number]

/** Allowed values for `credit_sessions.status`. */
export const CREDIT_SESSION_STATUSES = [
  "active",
  "settled",
  "aborted",
  "expired",
] as const
export type CreditSessionStatus = (typeof CREDIT_SESSION_STATUSES)[number]

/** Allowed values for `credit_sessions.abort_reason`. */
export const CREDIT_ABORT_REASONS = [
  "credit_exhausted",
  "client_disconnect",
  "provider_error",
  "expired",
] as const
export type CreditAbortReason = (typeof CREDIT_ABORT_REASONS)[number]
