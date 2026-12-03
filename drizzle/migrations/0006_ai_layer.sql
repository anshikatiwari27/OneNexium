-- 0006 — AI intelligence layer tables and project extensions.
--
-- Idempotent. Safe to re-run. Uses CREATE TABLE IF NOT EXISTS / ADD COLUMN IF NOT EXISTS
-- so a partial run (e.g. interrupted by DDL lock) can be resumed.

CREATE TABLE IF NOT EXISTS "workspaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"industry" text,
	"description" text,
	"brand_color" text,
	"font_style" text,
	"logo_asset_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "workspaces" ADD CONSTRAINT "workspaces_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workspaces_owner_user_id_idx" ON "workspaces" USING btree ("owner_user_id");
--> statement-breakpoint

-- Projects: add AI layer columns (nullable — backfilled below for existing rows).
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "workspace_id" uuid;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "tenant_id" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "subdomain" text;
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "production_url" text;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "projects" ADD CONSTRAINT "projects_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "projects" ADD CONSTRAINT "projects_tenant_id_unique" UNIQUE ("tenant_id");
EXCEPTION
	WHEN duplicate_object THEN null;
	WHEN duplicate_table THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "projects" ADD CONSTRAINT "projects_subdomain_unique" UNIQUE ("subdomain");
EXCEPTION
	WHEN duplicate_object THEN null;
	WHEN duplicate_table THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_workspace_id_idx" ON "projects" USING btree ("workspace_id");
--> statement-breakpoint

-- Backfill: one implicit workspace per legacy user that owns a project but has no workspace yet.
INSERT INTO "workspaces" ("id", "owner_user_id", "name", "created_at", "updated_at")
SELECT gen_random_uuid(), u.id, COALESCE(u.name, split_part(u.email, '@', 1), 'My Workspace'), now(), now()
FROM "users" u
WHERE EXISTS (SELECT 1 FROM "projects" p WHERE p.user_id = u.id)
	AND NOT EXISTS (SELECT 1 FROM "workspaces" w WHERE w.owner_user_id = u.id);
--> statement-breakpoint

UPDATE "projects" p
SET "workspace_id" = w.id
FROM "workspaces" w
WHERE p."workspace_id" IS NULL AND w."owner_user_id" = p."user_id";
--> statement-breakpoint

-- Project messages: structured metadata + token count.
ALTER TABLE "project_messages" ADD COLUMN IF NOT EXISTS "metadata" jsonb;
--> statement-breakpoint
ALTER TABLE "project_messages" ADD COLUMN IF NOT EXISTS "token_count" integer;
--> statement-breakpoint

-- project_pages
CREATE TABLE IF NOT EXISTS "project_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"route" text NOT NULL,
	"component_name" text NOT NULL,
	"last_generated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_pages" ADD CONSTRAINT "project_pages_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_pages_project_id_idx" ON "project_pages" USING btree ("project_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_pages_project_route_unique" ON "project_pages" USING btree ("project_id","route");
--> statement-breakpoint

-- build_jobs
CREATE TABLE IF NOT EXISTS "build_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"attempt" integer DEFAULT 1 NOT NULL,
	"image_tag" text,
	"image_uri" text,
	"error_payload" jsonb,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "build_jobs" ADD CONSTRAINT "build_jobs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "build_jobs_project_id_idx" ON "build_jobs" USING btree ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "build_jobs_status_idx" ON "build_jobs" USING btree ("status");
--> statement-breakpoint

-- ai_generation_runs
CREATE TABLE IF NOT EXISTS "ai_generation_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"total_cost_cents" integer DEFAULT 0 NOT NULL,
	"tool_calls_json" jsonb,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"trace_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_generation_runs" ADD CONSTRAINT "ai_generation_runs_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "ai_generation_runs" ADD CONSTRAINT "ai_generation_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_generation_runs_project_id_idx" ON "ai_generation_runs" USING btree ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_generation_runs_user_id_idx" ON "ai_generation_runs" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_generation_runs_created_at_idx" ON "ai_generation_runs" USING btree ("created_at");
