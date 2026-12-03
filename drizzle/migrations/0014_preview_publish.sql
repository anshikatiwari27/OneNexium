-- Projects: track preview and live builds separately
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "preview_url" text;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "preview_build_job_id" uuid;--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "live_build_job_id" uuid;--> statement-breakpoint

-- Build jobs: track environment and publish timestamp
ALTER TABLE "build_jobs" ADD COLUMN IF NOT EXISTS "environment" text NOT NULL DEFAULT 'preview';--> statement-breakpoint
ALTER TABLE "build_jobs" ADD COLUMN IF NOT EXISTS "published_at" timestamptz;--> statement-breakpoint

-- Foreign keys for the new project columns (idempotent — resume after partial run)
DO $$ BEGIN
	ALTER TABLE "projects" ADD CONSTRAINT "projects_preview_build_job_id_fk" FOREIGN KEY ("preview_build_job_id") REFERENCES "build_jobs"("id") ON DELETE SET NULL;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "projects" ADD CONSTRAINT "projects_live_build_job_id_fk" FOREIGN KEY ("live_build_job_id") REFERENCES "build_jobs"("id") ON DELETE SET NULL;
EXCEPTION
	WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint

-- Backfill: existing live projects get their current state as live_build_job_id
UPDATE "projects" p
SET "live_build_job_id" = (
  SELECT bj."id" FROM "build_jobs" bj
  WHERE bj."project_id" = p."id"
    AND bj."status" = 'succeeded'
  ORDER BY bj."started_at" DESC
  LIMIT 1
)
WHERE p."status" = 'live';--> statement-breakpoint

-- Mark existing succeeded builds as production environment
UPDATE "build_jobs"
SET "environment" = 'production'
WHERE "status" = 'succeeded';
