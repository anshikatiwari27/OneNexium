ALTER TABLE "projects" ADD COLUMN "builder_mode" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN "builder_context" jsonb;
