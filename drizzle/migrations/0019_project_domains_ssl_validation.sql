-- 0019 — ACM SSL DNS validation fields on project_domains.
--
-- Stores the CNAME name/value shown to users while a custom-domain certificate
-- is pending validation. Idempotent (IF NOT EXISTS).

ALTER TABLE "project_domains"
  ADD COLUMN IF NOT EXISTS "ssl_validation_name" text;
--> statement-breakpoint
ALTER TABLE "project_domains"
  ADD COLUMN IF NOT EXISTS "ssl_validation_value" text;
