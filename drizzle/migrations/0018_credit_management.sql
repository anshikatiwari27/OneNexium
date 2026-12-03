-- 0018 — Credit Management Engine.
--
-- Adds:
--   1. Cached wallet columns on `users`:
--        - `credit_balance`            (running balance, settled credits)
--        - `reserved_credits`          (in-flight hold from active sessions)
--        - `credit_balance_updated_at` (last balance mutation timestamp)
--   2. Append-only `credit_tokens` ledger of every settled credit movement
--      (purchase / usage / refund / bonus / expiry / adjustment).
--   3. `credit_sessions` for the in-flight reservation lifecycle from the
--      workflow ("CREDITS" + "AI SESSION" lanes — pre-flight balance check,
--      FOR UPDATE lock, mid-stream token tracking, settle in finally).
--
-- Idempotent. Safe to re-run. Uses `IF NOT EXISTS` and `DO $$` blocks for
-- foreign keys so a partial run can be resumed (matches the project pattern
-- in `0006_ai_layer.sql`, `0007_project_panels.sql`, `0016_form_system.sql`).
-- Existing rows in `users` default to `credit_balance = 0` / `reserved_credits = 0`,
-- which is the correct starting state for accounts created before this migration.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "credit_balance" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "reserved_credits" integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "credit_balance_updated_at" timestamp with time zone NOT NULL DEFAULT now();
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- credit_tokens — append-only ledger
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "credit_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "transaction_type" text NOT NULL,
  "source" text NOT NULL DEFAULT 'system',
  "amount" integer NOT NULL,
  "balance_after" integer NOT NULL,
  "status" text NOT NULL DEFAULT 'active',
  "expires_at" timestamp with time zone,
  "idempotency_key" text NOT NULL,
  "reference_id" text,
  "description" text,
  "metadata" jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "credit_tokens"
    ADD CONSTRAINT "credit_tokens_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint

-- Per-user idempotency: same (user_id, idempotency_key) is at most one row.
CREATE UNIQUE INDEX IF NOT EXISTS "credit_tokens_user_idem_unique"
  ON "credit_tokens" USING btree ("user_id", "idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_tokens_user_id_idx"
  ON "credit_tokens" USING btree ("user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_tokens_created_at_idx"
  ON "credit_tokens" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_tokens_user_created_idx"
  ON "credit_tokens" USING btree ("user_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_tokens_user_status_idx"
  ON "credit_tokens" USING btree ("user_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_tokens_type_created_idx"
  ON "credit_tokens" USING btree ("transaction_type", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_tokens_expiry_sweep_idx"
  ON "credit_tokens" USING btree ("status", "expires_at");
--> statement-breakpoint

-- ---------------------------------------------------------------------------
-- credit_sessions — in-flight reservation lifecycle
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS "credit_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "feature_key" text NOT NULL,
  "model_id" text NOT NULL,
  "reserved_credits" integer NOT NULL,
  "used_credits" integer NOT NULL DEFAULT 0,
  "settled_credits" integer,
  "input_tokens" integer NOT NULL DEFAULT 0,
  "output_tokens" integer NOT NULL DEFAULT 0,
  "cache_read_tokens" integer NOT NULL DEFAULT 0,
  "cache_write_tokens" integer NOT NULL DEFAULT 0,
  "status" text NOT NULL DEFAULT 'active',
  "abort_reason" text,
  "idempotency_key" text NOT NULL,
  "ai_run_id" uuid,
  "trace_id" text,
  "metadata" jsonb,
  "started_at" timestamp with time zone NOT NULL DEFAULT now(),
  "settled_at" timestamp with time zone,
  "expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "credit_sessions"
    ADD CONSTRAINT "credit_sessions_user_id_users_id_fk"
    FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "credit_sessions"
    ADD CONSTRAINT "credit_sessions_ai_run_id_ai_generation_runs_id_fk"
    FOREIGN KEY ("ai_run_id") REFERENCES "public"."ai_generation_runs"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint

CREATE UNIQUE INDEX IF NOT EXISTS "credit_sessions_user_idem_unique"
  ON "credit_sessions" USING btree ("user_id", "idempotency_key");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_sessions_user_status_idx"
  ON "credit_sessions" USING btree ("user_id", "status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_sessions_status_started_idx"
  ON "credit_sessions" USING btree ("status", "started_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "credit_sessions_expiry_sweep_idx"
  ON "credit_sessions" USING btree ("status", "expires_at");
