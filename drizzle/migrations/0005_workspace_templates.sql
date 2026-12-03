CREATE TABLE IF NOT EXISTS "workspace_templates" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"category" text NOT NULL,
	"prompt" text NOT NULL,
	"preview_asset_key" text NOT NULL,
	"tags" jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "workspace_templates_slug_unique" ON "workspace_templates" USING btree ("slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workspace_templates_category_idx" ON "workspace_templates" USING btree ("category");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workspace_templates_sort_idx" ON "workspace_templates" USING btree ("sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workspace_templates_published_sort_idx" ON "workspace_templates" USING btree ("is_published","sort_order");
--> statement-breakpoint
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "template_id" uuid;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "projects" ADD CONSTRAINT "projects_template_id_workspace_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."workspace_templates"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "projects_template_id_idx" ON "projects" USING btree ("template_id");
--> statement-breakpoint
INSERT INTO "workspace_templates" ("id","slug","title","description","category","prompt","preview_asset_key","tags","sort_order","is_published") VALUES
	('a0000001-0000-4000-8000-000000000001'::uuid,'ai-marketing-platform','AI Marketing Platform','Full SaaS landing page with pricing, features, and sign-up flow','startup','Build a SaaS landing page for an AI marketing tool','nx-tpl-ai-marketing','["SaaS","Landing Page","AI"]'::jsonb,1,true),
	('a0000001-0000-4000-8000-000000000002'::uuid,'luxury-watch-store','Luxury Watch Store','Premium e-commerce with product catalog, cart, and checkout','ecommerce','Create a luxury watch ecommerce store with dark theme','nx-tpl-luxury-watch','["E-commerce","Luxury","Dark"]'::jsonb,2,true),
	('a0000001-0000-4000-8000-000000000003'::uuid,'creative-portfolio','Creative Portfolio','Stunning portfolio with image gallery and project showcase','portfolio','Design a creative portfolio with image gallery','nx-tpl-creative-portfolio','["Portfolio","Gallery","Creative"]'::jsonb,3,true),
	('a0000001-0000-4000-8000-000000000004'::uuid,'analytics-dashboard','Analytics Dashboard','Data-rich dashboard with charts, metrics, and team management','saas','Build a SaaS analytics dashboard with charts and graphs','nx-tpl-analytics-dash','["Dashboard","Analytics","Charts"]'::jsonb,4,true),
	('a0000001-0000-4000-8000-000000000005'::uuid,'ai-chat-assistant','AI Chat Assistant','Modern chatbot interface with conversation history and settings','ai','Create an AI chatbot tool with modern UI','nx-tpl-ai-chat','["AI","Chat","Futuristic"]'::jsonb,5,true),
	('a0000001-0000-4000-8000-000000000006'::uuid,'fitness-tracker','Fitness Tracker','Mobile-first fitness app with workout plans and progress tracking','mobile','Make a fitness tracking mobile app landing page','nx-tpl-fitness','["Mobile","Fitness","Health"]'::jsonb,6,true),
	('a0000001-0000-4000-8000-000000000007'::uuid,'startup-landing-page','Startup Landing Page','Clean startup website with hero, testimonials, and pricing','startup','Build a modern startup landing page with animations','nx-tpl-ai-marketing','["Startup","Landing Page","Modern"]'::jsonb,7,true),
	('a0000001-0000-4000-8000-000000000008'::uuid,'fashion-boutique','Fashion Boutique','Elegant online store with lookbooks and size guides','ecommerce','Create a fashion boutique e-commerce website','nx-tpl-luxury-watch','["Fashion","E-commerce","Elegant"]'::jsonb,8,true),
	('a0000001-0000-4000-8000-000000000009'::uuid,'developer-portfolio','Developer Portfolio','Minimal dev portfolio with project cards and tech stack','portfolio','Design a minimal developer portfolio with dark theme','nx-tpl-creative-portfolio','["Developer","Minimal","Dark"]'::jsonb,9,true)
ON CONFLICT ("slug") DO UPDATE SET
	"title" = EXCLUDED."title",
	"description" = EXCLUDED."description",
	"category" = EXCLUDED."category",
	"prompt" = EXCLUDED."prompt",
	"preview_asset_key" = EXCLUDED."preview_asset_key",
	"tags" = EXCLUDED."tags",
	"sort_order" = EXCLUDED."sort_order",
	"is_published" = EXCLUDED."is_published",
	"updated_at" = now();
