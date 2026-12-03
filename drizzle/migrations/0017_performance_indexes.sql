CREATE INDEX IF NOT EXISTS "users_created_at_idx" ON "users" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "build_jobs_started_at_idx" ON "build_jobs" USING btree ("started_at");
