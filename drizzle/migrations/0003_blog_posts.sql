CREATE TABLE IF NOT EXISTS "blog_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"excerpt" text NOT NULL,
	"category" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"read_minutes" integer DEFAULT 5 NOT NULL,
	"author_name" text NOT NULL,
	"author_role" text NOT NULL,
	"sections" jsonb NOT NULL,
	"status" text DEFAULT 'published' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "blog_posts_slug_unique" ON "blog_posts" USING btree ("slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "blog_posts_published_at_idx" ON "blog_posts" USING btree ("published_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "blog_posts_status_published_at_idx" ON "blog_posts" USING btree ("status","published_at");
