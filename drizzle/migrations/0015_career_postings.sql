CREATE TABLE IF NOT EXISTS "career_postings" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "title" text NOT NULL,
  "department" text NOT NULL,
  "location" text NOT NULL,
  "type" text NOT NULL,
  "experience" text NOT NULL,
  "salary_range" text,
  "description" text NOT NULL,
  "content_html" text DEFAULT '' NOT NULL,
  "apply_url" text,
  "status" text DEFAULT 'draft' NOT NULL,
  "published_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "career_postings_slug_unique" ON "career_postings" USING btree ("slug");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "career_postings_status_published_at_idx" ON "career_postings" USING btree ("status","published_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "career_postings_department_idx" ON "career_postings" USING btree ("department");
