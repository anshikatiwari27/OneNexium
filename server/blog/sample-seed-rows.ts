import type { BlogSection } from "@/features/blog/types"
import type { NewBlogPostRow } from "@/server/db/schema"
import { blogSectionsToHtml } from "@/server/blog/sections-to-html"

type SeedDefinition = Omit<
  NewBlogPostRow,
  "id" | "createdAt" | "updatedAt" | "sections"
> & {
  sections: BlogSection[]
}

const DEFINITIONS: SeedDefinition[] = [
  {
    slug: "shipping-ai-native-products",
    title: "Shipping AI-native products without losing craft",
    excerpt:
      "How high-performing teams pair generative speed with reviewable systems, clear ownership, and quality gates that scale.",
    category: "Engineering",
    publishedAt: new Date("2026-04-02T12:00:00.000Z"),
    readMinutes: 8,
    authorName: "Maya Chen",
    authorRole: "Product Engineering",
    coverImageUrl: "https://picsum.photos/seed/nx-blog-shipping/1200/675",
    status: "published",
    sections: [
      {
        type: "paragraph",
        text: "The fastest teams treat AI as an accelerator, not a substitute for judgment. They invest in prompts as interfaces, traces as telemetry, and human review where risk is concentrated. The result is not more output for its own sake — it is a tighter loop from hypothesis to validated learning.",
      },
      {
        type: "h2",
        text: "Design for inspectability",
      },
      {
        type: "paragraph",
        text: "When generation is opaque, quality becomes luck. Instrument every meaningful step: what was requested, what context was assembled, what changed, and what was deployed. Inspectability turns one-off miracles into a repeatable operating model your org can trust.",
      },
      {
        type: "quote",
        text: "Speed without signal is just expensive motion.",
      },
      {
        type: "h2",
        text: "Where humans stay in the loop",
      },
      {
        type: "paragraph",
        text: "Reserve human attention for architecture boundaries, security posture, customer-visible copy, and anything that touches money or compliance. Automate the scaffolding around those decisions so reviewers spend minutes, not days, on each release.",
      },
    ],
  },
  {
    slug: "from-prompt-to-production",
    title: "From prompt to production: a practical delivery ladder",
    excerpt:
      "A staged approach that keeps builders safe while still honoring the promise of rapid iteration — from first artifact to customer-ready surface.",
    category: "Playbooks",
    publishedAt: new Date("2026-03-24T12:00:00.000Z"),
    readMinutes: 6,
    authorName: "Jordan Ellis",
    authorRole: "Solutions",
    coverImageUrl: "https://picsum.photos/seed/nx-blog-prompt/1200/675",
    status: "published",
    sections: [
      {
        type: "paragraph",
        text: "Most failures between “cool demo” and “we can ship this” come from skipping rungs on the ladder. Start with a thin vertical slice: auth boundary, one core workflow, and observability you would actually page on. Expand surface area only after that slice survives realistic load and edit cycles.",
      },
      {
        type: "h2",
        text: "Stage 1 — believable prototype",
      },
      {
        type: "paragraph",
        text: "Optimize for clarity over completeness. Name your constraints explicitly: performance budgets, accessibility bar, and the environments you must support. A believable prototype is one your stakeholders can critique without you apologizing for missing basics.",
      },
      {
        type: "h2",
        text: "Stage 2 — hardening pass",
      },
      {
        type: "paragraph",
        text: "Introduce error budgets, rollback paths, and content safety checks. Treat edits as first-class: the same rigor you apply to greenfield generation should apply when the model revises existing work. Regressions discovered late are almost always cheaper to prevent than to unwind.",
      },
      {
        type: "quote",
        text: "Ship in slices, not splinters.",
      },
    ],
  },
  {
    slug: "workspace-collaboration-primer",
    title: "Workspace collaboration that scales with your team",
    excerpt:
      "Roles, visibility, and shared context — the primitives that keep multi-player building fast, safe, and pleasant as headcount grows.",
    category: "Product",
    publishedAt: new Date("2026-03-14T12:00:00.000Z"),
    readMinutes: 5,
    authorName: "Sam Rivera",
    authorRole: "Product Design",
    coverImageUrl: "https://picsum.photos/seed/nx-blog-collab/1200/675",
    status: "published",
    sections: [
      {
        type: "paragraph",
        text: "Collaboration breaks when permissions are an afterthought. Lead with a simple matrix: who can propose changes, who can merge them into customer-visible surfaces, and who can spend budget. Make the default restrictive, then widen deliberately as teams prove their workflows.",
      },
      {
        type: "h2",
        text: "Shared context beats shared screens",
      },
      {
        type: "paragraph",
        text: "The best collaborative tools converge on a single narrative: what we are building, why it matters, and what changed since yesterday. Notifications should reinforce that story — not create a parallel inbox your team learns to ignore.",
      },
      {
        type: "h2",
        text: "Operational kindness",
      },
      {
        type: "paragraph",
        text: "Small affordances compound: clear ownership on projects, explicit handoffs between roles, and respectful defaults for async review. The UI should make the right thing obvious so teams spend energy on customers, not coordination tax.",
      },
    ],
  },
  {
    slug: "design-systems-for-generated-ui",
    title: "Design systems that survive generated UI",
    excerpt:
      "Tokens, constraints, and component contracts that keep AI-assisted output on-brand without hand-fixing every screen.",
    category: "Design",
    publishedAt: new Date("2026-03-05T12:00:00.000Z"),
    readMinutes: 7,
    authorName: "Alex Morgan",
    authorRole: "Brand Systems",
    coverImageUrl: "https://picsum.photos/seed/nx-blog-design/1200/675",
    status: "published",
    sections: [
      {
        type: "paragraph",
        text: "Generated interfaces drift when the system prompt is the only source of truth. Codify your brand as machine-readable constraints: typography scales, spacing rhythm, semantic color roles, and component APIs that reject invalid composition at build time where possible.",
      },
      {
        type: "h2",
        text: "Prefer contracts over examples",
      },
      {
        type: "paragraph",
        text: "Examples teach patterns; contracts enforce them. Pair reference implementations with lint rules, visual regression suites, and accessibility checks in CI. The goal is not to forbid creativity — it is to channel it inside a boundary your brand and customers can rely on.",
      },
      {
        type: "quote",
        text: "Consistency is a product feature.",
      },
      {
        type: "h2",
        text: "Evolving the system with the product",
      },
      {
        type: "paragraph",
        text: "Treat the design system as a living dependency. When new primitives prove useful in generated work, promote them deliberately with versioning and migration notes. Teams should always know which generation of the system their shipped surfaces target.",
      },
    ],
  },
]

/** Rows ready for `db.insert(blogPosts)` — single source for `pnpm db:seed-blog`. */
export const SAMPLE_BLOG_SEED_ROWS: NewBlogPostRow[] = DEFINITIONS.map(
  (d) => ({
    slug: d.slug,
    title: d.title,
    excerpt: d.excerpt,
    category: d.category,
    publishedAt: d.publishedAt,
    readMinutes: d.readMinutes,
    authorName: d.authorName,
    authorRole: d.authorRole,
    coverImageUrl: d.coverImageUrl ?? null,
    contentHtml: blogSectionsToHtml(d.sections),
    sections: d.sections,
    status: d.status,
  }),
)
