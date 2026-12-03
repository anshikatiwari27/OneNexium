-- Rich builder prompts for templates + catalog expansion.
ALTER TABLE "workspace_templates" ADD COLUMN IF NOT EXISTS "detailed_prompt" text DEFAULT '' NOT NULL;
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = "prompt" WHERE "detailed_prompt" = '';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Build a polished multi-page marketing site for a fictional B2B SaaS called NexFlow AI that helps teams generate and test ad copy with live performance analytics.

Include:
- Home: heroic headline, subcopy, primary CTA (Start free trial), secondary CTA (Book demo), logo strip, three feature cards with concise benefit copy, testimonial carousel (3 quotes), metrics band (e.g. +32% CTR), FAQ accordion, footer with sitemap and newsletter.

- Pricing: Starter / Growth / Enterprise with monthly-annual toggle, comparison table, and FAQ about billing.

- Sign-up: short form (name, work email, company size) with privacy note.

Design: clean light theme, deep blue and violet accents, subtle gradient hero, WCAG-minded contrast, fully responsive. Use realistic marketing copy — no lorem ipsum.$t$ WHERE "slug" = 'ai-marketing-platform';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Create a premium e-commerce experience for a luxury watch brand (fictional name Aureus Timepieces).

Scope:
- Home: full-bleed hero with product spotlight, editorial story block, craftsmanship section, featured collection grid.

- Catalog: filterable grid (sport, dress, limited), sort, quick-view style hover states.

- Product detail: large imagery, specs table, care instructions, related pieces.

- Cart + checkout: stepped flow (bag → details → confirm) — UI only, no real payments.

Aesthetic: dark, editorial typography, gold accent lines, generous spacing, cinematic imagery placeholders. Mobile-first layout.$t$ WHERE "slug" = 'luxury-watch-store';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Design a bold creative portfolio for a multidisciplinary designer (photography, brand, motion).

Pages:
- Home: asymmetric hero, reel/featured project mosaic, short bio, press quotes.

- Work index: masonry or staggered grid with hover titles and disciplines.

- Case study template example: problem, role, process, outcomes, image gallery.

- About / Contact: timeline, tools list, contact form.

Motion: tasteful scroll reveals (CSS or light JS). Palette: high contrast with one accent color. Show personality — avoid generic “card” AI slop.$t$ WHERE "slug" = 'creative-portfolio';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Build an analytics dashboard web app shell for a SaaS called Orbit Metrics (team productivity + revenue).

Include:
- Sidebar nav: Overview, Reports, Teams, Settings.
- Overview: KPI row (MRR, active users, churn, latency), line chart + bar chart placeholders, recent activity feed, top cohorts table.
- Reports: date-range picker, export button (UI), saved views list.
- Teams: roster table with roles and seats used.
- Settings: workspace name, billing placeholder, API key mask UI.

Use a restrained light UI, compact density, consistent chart colors, empty states with helpful copy. Responsive: collapse sidebar to icon rail on tablet.$t$ WHERE "slug" = 'analytics-dashboard';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Create a modern AI assistant product UI named Lattice Chat aimed at knowledge workers.

Screens:
- Main chat: message list, composer with attachment + model selector UI, streaming-style message bubbles, code-block styling.
- History sidebar: searchable past threads, pin + rename affordances.
- Settings: model preferences, temperature slider, data retention explainer, keyboard shortcuts modal.

Visual: glassy panels optional, dark or light theme toggle in header, crisp typography, subtle animated gradient in header. Focus on polish and accessibility.$t$ WHERE "slug" = 'ai-chat-assistant';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Landing experience for a mobile fitness product PulseLoop — workouts, habit streaks, and wearables integration (marketing only).

Sections:
- Hero with device mockup frame, App Store / Play badges (non-functional).
- Program highlights: strength, HIIT, mobility cards with durations.
- Progress story: streak calendar visualization, before/after style stats.
- Trainer roster teaser, pricing teaser, testimonials, FAQ, footer CTA.

Look: energetic but not neon overload, plenty of breathing room, rounded cards, illustrative icons.$t$ WHERE "slug" = 'fitness-tracker';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Startup landing for a devtool called ShipLoop (release automation).

Structure:
- Hero with terminal-inspired motif (decorative), headline, early-access signup form.
- Problem / solution narrative, three pillar features with diagrams placeholders.
- Integrations row (GitHub, Slack, etc. as styled badges).
- Pricing teaser, security/compliance strip, docs link section, team hiring CTA.

Style: minimal, monospace accents, lots of whitespace, slight grid background pattern.$t$ WHERE "slug" = 'startup-landing-page';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Fashion boutique e-commerce for Atelier Row — editorial lookbook + shop.

Deliver:
- Lookbook hero with seasonal campaign, scroll storytelling.
- Shop grid with size/color chips (UI state only), editorial captions.
- Size guide modal content, shipping & returns page template.
- Story page about the atelier.

Palette: soft neutrals with one accent (sage or clay). Typography-led, magazine spacing.$t$ WHERE "slug" = 'fashion-boutique';
--> statement-breakpoint
UPDATE "workspace_templates" SET "detailed_prompt" = $t$Minimal developer portfolio for a full-stack engineer.

Content blocks:
- Intro with headline, stack chips (TypeScript, React, Node, Postgres), availability pill.
- Projects: cards linking to “case studies” with stack tags and outcome bullets.
- Open-source section listing repos with stars placeholder.
- Writing / blog index with three sample posts.
- Contact: email, socials, calendar link UI.

Theme: dark, monospace for code samples, compact layout, keyboard-nav friendly.$t$ WHERE "slug" = 'developer-portfolio';
--> statement-breakpoint
INSERT INTO "workspace_templates" ("id","slug","title","description","category","prompt","detailed_prompt","preview_asset_key","tags","sort_order","is_published")
VALUES
	('a0000001-0000-4000-8000-000000000010'::uuid,'brasserie-local','Brasserie & Reservations','Restaurant site with menu highlights, hours, and booking CTA','startup','Neighborhood brasserie with seasonal menu and reservations','$m$Design a restaurant marketing site for “Marché Lune”, a neighborhood brasserie.

Pages:
- Home: hero with interior photo placeholder, hours strip, reservation CTA, Chef’s note, highlights of 4 signature dishes with prices.
- Menu: categorized sections (small plates, mains, desserts, drinks) with dietary icons (V, GF) as labels.
- Private events + large parties inquiry form layout.
- Location: embedded map placeholder, transit note, parking copy.

Warm palette (cream, olive, terracotta), tasteful serif headlines, responsive menu that reads well on phones. No real booking backend — buttons trigger modal explaining “demo”.$m$','nx-tpl-brasserie','["Restaurant","Local","Menu"]'::jsonb,10,true),
	('a0000001-0000-4000-8000-000000000011'::uuid,'saas-help-desk','Customer Support Hub','Help center with ticket triage and knowledge base','saas','$s$SaaS help center with docs search and ticket triage UI','$s$Build an internal-facing support console prototype called DeskWave for a B2B SaaS (UI mock).

Areas:
- Inbox: triage table with SLA badges, priority, assignee avatar, bulk actions toolbar.
- Ticket detail: thread timeline, internal notes panel, macros sidebar, tags.
- Knowledge base editor list: article status (draft/published), last updated.
- Insights: ticket volume chart, CSAT trend, tag distribution.

Crisp neutral UI, status chips, keyboard shortcut hints in footnotes. Data can be static fixtures.$s$','nx-tpl-helpdesk','["Support","SaaS","Tickets"]'::jsonb,11,true),
	('a0000001-0000-4000-8000-000000000012'::uuid,'creator-newsletter','Newsletter & Paid Membership','Creator landing for paid newsletter and community','startup','$n$Landing page for a paid newsletter and community','$n$Marketing site for “Depth Notes”, a creator newsletter about product strategy.

Sections:
- Hero with founder photo placeholder, subscribe form, social proof subscriber count.
- Sample issue teasers with “read preview” cards.
- Pricing for monthly / annual patron tiers with perks list (comments, office hours).
- Archive preview grid, testimonials from readers, FAQ on deliverability and unsubscribing.

Friendly editorial typography, accent highlight color, generous line height.$n$','nx-tpl-newsletter','["Creator","Newsletter","Membership"]'::jsonb,12,true),
	('a0000001-0000-4000-8000-000000000013'::uuid,'real-estate-studio','Property Showcase','Listings-focused site for a boutique agency','startup','$r$Real estate listing site with map and filters','$r$Site for “Northline Studio”, a boutique buyer’s agency.

Features:
- Home: featured listings carousel, neighborhood guides teaser.
- Listings index: filters (price, beds, neighborhood), map + list split layout concept.
- Listing detail: photo gallery, facts grid, school notes placeholder, agent card, schedule showing CTA.
- About the team + buyer process steps.

Trust-forward design: lots of white space, serif accents, subtle map pins UI only.$r$','nx-tpl-realestate','["Real Estate","Listings","Agency"]'::jsonb,13,true),
	('a0000001-0000-4000-8000-000000000014'::uuid,'tech-conference','Conference & CFP','Event site with schedule tracks and speaker grid','startup','$c$Single-track tech conference marketing site with speakers and tickets','$c$Event microsite for “Vector Summit”, a developer conference.

Include:
- Hero with date, city, venue, primary “Get tickets” CTA, secondary “View schedule”.
- Speakers: responsive grid with headshots placeholder, talk titles, filter by track (Frontend, Platform, AI).
- Schedule: day tabs, session rows with time + room chips.
- Sponsors logo wall, code of conduct page stub, venue map placeholder.

Bold geometric background accents, dark mode optional toggle in header.$c$','nx-tpl-conference','["Event","Conference","Speakers"]'::jsonb,14,true),
	('a0000001-0000-4000-8000-000000000015'::uuid,'course-landing','Course & Cohort Landing','Instructor-led cohort course sales page','education','$e$Course landing page with curriculum and instructor bio','$e$Sales page for “Systems Design Studio”, a 6-week live cohort.

Content:
- Outcomes bullet list, week-by-week curriculum accordion, capstone description.
- Instructor bio with credentials, teaching philosophy quote.
- Cohort dates, seat counter (static), guarantee / refund policy copy.
- Student outcomes carousel, FAQ, enrollment application form UI.

Academic-but-modern: deep navy + warm accent, clear hierarchy, sticky CTA on desktop.$e$','nx-tpl-course','["Education","Course","Cohort"]'::jsonb,15,true),
	('a0000001-0000-4000-8000-000000000016'::uuid,'charity-impact','Nonprofit Impact Report','Story-driven fundraising and transparency site','startup','$f$Nonprofit annual impact site with stories and donation CTA','$f$Story site for “Hands Open Coalition”, a disaster relief.

Pages:
- Impact hero with stat band (meals, volunteers hours — illustrative numbers).
- Stories: three long-form story cards with imagery placeholders.
- Programs overview, financial transparency PDF link UI, volunteer signup.
- Donation page with suggested amounts and employer match note.

Hopeful palette (sky blue + coral highlights), accessible typography, emotional but not tacky.$f$','nx-tpl-charity','["Nonprofit","Impact","Fundraising"]'::jsonb,16,true),
	('a0000001-0000-4000-8000-000000000017'::uuid,'web3-project-hub','Web3 Project Hub','Token/NFT launch landing with roadmap and FAQ','startup','$w$Web3-style product hub with roadmap and communities links','$w$Launch page for “Nebula Keys”, a creative NFT access pass (marketing prototype only).

Sections:
- Futuristic hero, mint schedule timeline, supply + chain callouts (static text).
- Roadmap horizontal steps, team pseudonymous avatars, partner logos.
- FAQ on wallets and royalties, community links (Discord/X styled buttons, no real URLs).
- Footer disclaimer that this is a design demo.

Dark cosmic gradient, neon edge accents, glass panels — keep performance reasonable (prefer CSS).$w$','nx-tpl-web3','["Web3","Launch","Roadmap"]'::jsonb,17,true)
ON CONFLICT ("slug") DO UPDATE SET
	"title" = EXCLUDED."title",
	"description" = EXCLUDED."description",
	"category" = EXCLUDED."category",
	"prompt" = EXCLUDED."prompt",
	"detailed_prompt" = EXCLUDED."detailed_prompt",
	"preview_asset_key" = EXCLUDED."preview_asset_key",
	"tags" = EXCLUDED."tags",
	"sort_order" = EXCLUDED."sort_order",
	"is_published" = EXCLUDED."is_published",
	"updated_at" = now();
