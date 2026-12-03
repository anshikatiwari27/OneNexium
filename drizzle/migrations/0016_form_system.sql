CREATE TABLE IF NOT EXISTS "form_templates" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "description" text NOT NULL DEFAULT '',
  "fields" jsonb NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "form_templates_status_idx" ON "form_templates" USING btree ("status");
--> statement-breakpoint
ALTER TABLE "career_postings" ADD COLUMN IF NOT EXISTS "form_template_id" uuid;
--> statement-breakpoint
ALTER TABLE "career_postings" DROP CONSTRAINT IF EXISTS "career_postings_form_template_id_form_templates_id_fk";
--> statement-breakpoint
ALTER TABLE "career_postings" ADD CONSTRAINT "career_postings_form_template_id_form_templates_id_fk" FOREIGN KEY ("form_template_id") REFERENCES "public"."form_templates"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "form_submissions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "form_template_id" uuid NOT NULL,
  "career_posting_id" uuid,
  "data" jsonb NOT NULL,
  "submitter_email" text,
  "submitter_name" text,
  "status" text NOT NULL DEFAULT 'new',
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
ALTER TABLE "form_submissions" DROP CONSTRAINT IF EXISTS "form_submissions_form_template_id_form_templates_id_fk";
--> statement-breakpoint
ALTER TABLE "form_submissions" ADD CONSTRAINT "form_submissions_form_template_id_form_templates_id_fk" FOREIGN KEY ("form_template_id") REFERENCES "public"."form_templates"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "form_submissions" DROP CONSTRAINT IF EXISTS "form_submissions_career_posting_id_career_postings_id_fk";
--> statement-breakpoint
ALTER TABLE "form_submissions" ADD CONSTRAINT "form_submissions_career_posting_id_career_postings_id_fk" FOREIGN KEY ("career_posting_id") REFERENCES "public"."career_postings"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "form_submissions_form_template_id_idx" ON "form_submissions" USING btree ("form_template_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "form_submissions_career_posting_id_idx" ON "form_submissions" USING btree ("career_posting_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "form_submissions_status_idx" ON "form_submissions" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "form_submissions_created_at_idx" ON "form_submissions" USING btree ("created_at");
