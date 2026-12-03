/**
 * Static catalog of AI-insertable components. Each entry renders in the
 * Components panel and — on click — the panel posts the `prompt` into the AI
 * chat so Claude can generate the component in place.
 *
 * Keep this file free of DB access. Items are checked into git so the list is
 * versioned with the code and the AI can be fine-tuned against it.
 */

export type ComponentCategory =
  | "navigation"
  | "hero"
  | "content"
  | "forms"
  | "commerce"
  | "social-proof"
  | "feedback"

export type ComponentLibraryItem = {
  id: string
  name: string
  description: string
  category: ComponentCategory
  /** Prompt sent into the AI chat when the user inserts this component. */
  prompt: string
  /** Optional preview thumbnail S3 key, resolved client-side via `publicObjectUrl`. */
  previewThumb?: string
  /** Tags improve search within the panel. */
  tags?: string[]
}

export const COMPONENT_LIBRARY: readonly ComponentLibraryItem[] = [
  {
    id: "nav-primary",
    name: "Primary Navigation",
    description: "Sticky top nav with logo, links, and primary CTA.",
    category: "navigation",
    prompt:
      "Add a sticky top navigation bar at the top of the page with the project logo on the left, four menu links in the centre, and a primary call-to-action button on the right. Use the current brand colors.",
    tags: ["header", "menu"],
  },
  {
    id: "nav-footer",
    name: "Footer",
    description: "Multi-column footer with links, social icons, and copyright.",
    category: "navigation",
    prompt:
      "Add a site footer with three columns of navigation links, social media icons, a newsletter signup form, and a copyright line at the bottom. Match the existing page style.",
    tags: ["footer"],
  },
  {
    id: "hero-split",
    name: "Split Hero",
    description: "Headline + subcopy on the left, product screenshot on the right.",
    category: "hero",
    prompt:
      "Replace the hero section with a two-column split layout — an attention-grabbing headline and supporting paragraph on the left with two CTA buttons, and a product screenshot placeholder on the right.",
    tags: ["above-the-fold"],
  },
  {
    id: "hero-centered",
    name: "Centered Hero",
    description: "Tall centered hero with eyebrow, headline, and CTA.",
    category: "hero",
    prompt:
      "Replace the hero section with a centered hero — eyebrow label, large headline, supporting paragraph, and a primary + secondary CTA button pair. Add subtle background gradient.",
    tags: ["centered"],
  },
  {
    id: "features-three",
    name: "Three Feature Cards",
    description: "Three-up feature grid with icon, title, and description.",
    category: "content",
    prompt:
      "Add a features section with three cards in a row. Each card has an icon placeholder, a short feature title, and 1-2 lines of description.",
    tags: ["grid"],
  },
  {
    id: "features-alternating",
    name: "Alternating Features",
    description: "Alternating image + text rows describing the product.",
    category: "content",
    prompt:
      "Add a long-form features section with three rows of alternating image and text. Each row has an illustration on one side and a headline + paragraph + bullet list on the other.",
    tags: ["long-form"],
  },
  {
    id: "cta-banner",
    name: "CTA Banner",
    description: "Full-width banner with a bold CTA button.",
    category: "content",
    prompt:
      "Add a full-width call-to-action banner with a strong headline, supporting line, and a single primary button. Use a contrasting background color.",
    tags: ["conversion"],
  },
  {
    id: "contact-form",
    name: "Contact Form",
    description: "Name, email, message, and submit button.",
    category: "forms",
    prompt:
      "Add a contact form with name, email, and message fields plus a submit button. Wire the submit handler to /api/contact and show a success state after submission.",
    tags: ["form", "lead"],
  },
  {
    id: "newsletter-inline",
    name: "Inline Newsletter",
    description: "Email input + subscribe button in one line.",
    category: "forms",
    prompt:
      "Add an inline newsletter signup with a single email input and a subscribe button side-by-side. On submit, show a confirmation message.",
    tags: ["email"],
  },
  {
    id: "pricing-table",
    name: "Pricing Table",
    description: "Three-tier pricing plan with monthly/annual toggle.",
    category: "commerce",
    prompt:
      "Add a pricing section with three plan cards (Starter, Pro, Business) and a monthly/annual toggle. Each card lists 4-6 feature bullets and a CTA button.",
    tags: ["plans"],
  },
  {
    id: "testimonials-grid",
    name: "Testimonials Grid",
    description: "Grid of customer quotes with avatar and name.",
    category: "social-proof",
    prompt:
      "Add a testimonials section with six customer quotes in a responsive grid. Each quote has a short paragraph, an avatar placeholder, a name, and a role.",
    tags: ["quotes"],
  },
  {
    id: "logo-cloud",
    name: "Customer Logo Cloud",
    description: "A row of 5-7 customer logos with a small caption.",
    category: "social-proof",
    prompt:
      "Add a customer logo section with a short caption ('Trusted by teams at') and 6 logo placeholders arranged in a row.",
    tags: ["brand"],
  },
  {
    id: "faq-accordion",
    name: "FAQ Accordion",
    description: "Expandable questions + answers.",
    category: "feedback",
    prompt:
      "Add an FAQ section with 6 expandable questions. Use an accordion so only one answer is open at a time.",
    tags: ["faq"],
  },
] as const

export function listComponentsLibrary(): ComponentLibraryItem[] {
  return COMPONENT_LIBRARY.map((c) => ({ ...c }))
}
