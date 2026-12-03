-- 0019 — Performance indexes for cursor pagination and filtered queries.
-- Note: CONCURRENTLY is not used — Drizzle runs each migration file in a transaction,
-- and PostgreSQL forbids CREATE INDEX CONCURRENTLY inside a transaction.

CREATE INDEX IF NOT EXISTS "project_messages_cursor_idx"
  ON "project_messages" USING btree ("project_id", "sent_at" DESC, "id" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "ai_chat_messages_cursor_idx"
  ON "ai_chat_messages" USING btree ("chat_id", "sent_at" DESC, "id" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_user_edited_idx"
  ON "projects" USING btree ("user_id", "last_edited_at" DESC, "id" DESC);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_status_idx"
  ON "projects" USING btree ("status");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "blog_posts_category_idx"
  ON "blog_posts" USING btree ("category");
