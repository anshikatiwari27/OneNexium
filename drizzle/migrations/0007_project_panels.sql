-- 0007 — Project editor sidebar panels: per-project assets, secrets, domains,
-- commerce/auth/settings/branding, plus augmentations to project_pages.
--
-- Every statement is idempotent so a partial run can be safely resumed.
-- No destructive operations on existing rows or columns.

-- ---------------------------------------------------------------------------
-- project_pages augmentations (additive, nullable/defaulted).
-- ---------------------------------------------------------------------------
ALTER TABLE "project_pages" ADD COLUMN IF NOT EXISTS "title" text;
--> statement-breakpoint
ALTER TABLE "project_pages" ADD COLUMN IF NOT EXISTS "is_published" boolean DEFAULT true NOT NULL;
--> statement-breakpoint
ALTER TABLE "project_pages" ADD COLUMN IF NOT EXISTS "seo_meta" jsonb;
--> statement-breakpoint
ALTER TABLE "project_pages" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- project_assets — uploaded images / videos / docs stored in S3.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"s3_key" text NOT NULL,
	"name" text NOT NULL,
	"content_type" text NOT NULL,
	"bytes" integer DEFAULT 0 NOT NULL,
	"kind" text DEFAULT 'other' NOT NULL,
	"uploaded_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_assets" ADD CONSTRAINT "project_assets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_assets" ADD CONSTRAINT "project_assets_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_assets_project_id_idx" ON "project_assets" USING btree ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_assets_project_created_idx" ON "project_assets" USING btree ("project_id","created_at");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- project_secrets — metadata only. Values live in AWS Secrets Manager and
-- are referenced by `secret_manager_id`.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_secrets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"key" text NOT NULL,
	"secret_manager_id" text,
	"scope" text DEFAULT 'server' NOT NULL,
	"last_rotated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_secrets" ADD CONSTRAINT "project_secrets_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_secrets_project_key_unique" ON "project_secrets" USING btree ("project_id","key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_secrets_project_id_idx" ON "project_secrets" USING btree ("project_id");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- project_domains — custom domains + DNS / SSL verification state.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"ssl_status" text DEFAULT 'none' NOT NULL,
	"verification_token" text NOT NULL,
	"last_checked_at" timestamp with time zone,
	"verified_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_domains" ADD CONSTRAINT "project_domains_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "project_domains_domain_unique" ON "project_domains" USING btree (lower("domain"));
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_domains_project_id_idx" ON "project_domains" USING btree ("project_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_domains_status_idx" ON "project_domains" USING btree ("status");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- project_commerce_settings — one row per project, Stripe config flags.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_commerce_settings" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"stripe_publishable_key_ref" text,
	"stripe_secret_key_ref" text,
	"provider" text DEFAULT 'stripe' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_commerce_settings" ADD CONSTRAINT "project_commerce_settings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- project_auth_settings — provider toggles for end-user auth in the tenant app.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_auth_settings" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"providers" jsonb,
	"email_from_domain" text,
	"allow_signup" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_auth_settings" ADD CONSTRAINT "project_auth_settings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- project_settings — SEO, visibility, analytics, app-wide knobs.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_settings" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"description" text,
	"app_visibility" text DEFAULT 'private' NOT NULL,
	"seo_title" text,
	"seo_description" text,
	"og_image_key" text,
	"analytics_id" text,
	"allow_indexing" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_settings" ADD CONSTRAINT "project_settings_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- project_branding — per-project brand overrides (logo, palette, fonts).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "project_branding" (
	"project_id" uuid PRIMARY KEY NOT NULL,
	"primary_color" text,
	"secondary_color" text,
	"accent_color" text,
	"font_family" text,
	"logo_asset_key" text,
	"favicon_asset_key" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "project_branding" ADD CONSTRAINT "project_branding_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
