/**
 * Pre-made "full page section" scaffolds. Unlike the components library, these
 * describe entire layout blocks a user can drop into a page to go from idea
 * to first draft in one click.
 */

export type SectionCategory =
  | "landing"
  | "marketing"
  | "product"
  | "saas"
  | "commerce"
  | "legal"

export type SectionLibraryItem = {
  id: string
  name: string
  description: string
  category: SectionCategory
  prompt: string
  previewThumb?: string
  tags?: string[]
}

export const SECTION_LIBRARY: readonly SectionLibraryItem[] = [
  {
    id: "landing-product-launch",
    name: "Product Launch Landing",
    description:
      "Hero → feature grid → testimonials → pricing → footer CTA scaffold.",
    category: "landing",
    prompt:
      "Build a product launch landing page with: (1) a sticky nav, (2) a centered hero with headline and two CTAs, (3) a 3-up feature grid, (4) a testimonial carousel, (5) a three-tier pricing table, and (6) a final call-to-action banner above the footer.",
    tags: ["landing", "launch"],
  },
  {
    id: "marketing-about",
    name: "About Page",
    description: "Mission → team grid → timeline → contact.",
    category: "marketing",
    prompt:
      "Build an About page with a mission statement section, a grid of team member cards (photo, name, role), a company timeline with 5 milestones, and a short contact section.",
    tags: ["team", "mission"],
  },
  {
    id: "marketing-pricing",
    name: "Pricing Page",
    description: "Tiered pricing + feature comparison + FAQ.",
    category: "marketing",
    prompt:
      "Build a Pricing page with a monthly/annual toggle, three plan cards, a comparison table listing which features are available on each plan, and an FAQ accordion at the bottom.",
    tags: ["pricing"],
  },
  {
    id: "saas-dashboard-shell",
    name: "SaaS Dashboard Shell",
    description: "Sidebar + topbar + main content placeholder.",
    category: "saas",
    prompt:
      "Create a dashboard layout with a collapsible left sidebar (5 nav items), a topbar with a search input and user menu, and a main content area with a header and a placeholder for widgets.",
    tags: ["dashboard", "app"],
  },
  {
    id: "product-case-study",
    name: "Case Study",
    description: "Customer story with metrics and quotes.",
    category: "product",
    prompt:
      "Build a case study page with a customer story section, a metrics strip (3 large numbers), a quote callout with a photo, and a related case studies grid at the bottom.",
    tags: ["story"],
  },
  {
    id: "commerce-shop-home",
    name: "Shop Home",
    description: "Hero + product grid + categories + newsletter.",
    category: "commerce",
    prompt:
      "Build an e-commerce home page with: a full-bleed hero image with CTA, a 'Shop by category' section with 4 large cards, a featured products grid of 8 items, and a newsletter signup strip.",
    tags: ["shop"],
  },
  {
    id: "commerce-pdp",
    name: "Product Detail",
    description: "Gallery + details + reviews scaffold.",
    category: "commerce",
    prompt:
      "Build a product detail page with a photo gallery on the left (main image + 4 thumbnails), product title, price, description, variant picker, quantity, add-to-cart button on the right, and a reviews section below.",
    tags: ["pdp"],
  },
  {
    id: "legal-privacy",
    name: "Privacy Policy",
    description: "Long-form privacy policy scaffold.",
    category: "legal",
    prompt:
      "Build a Privacy Policy page with a table of contents, sections for Information We Collect, How We Use It, Sharing, User Rights, Cookies, and Contact. Use a clean long-form typography style.",
    tags: ["legal"],
  },
] as const

export function listSectionsLibrary(): SectionLibraryItem[] {
  return SECTION_LIBRARY.map((s) => ({ ...s }))
}
