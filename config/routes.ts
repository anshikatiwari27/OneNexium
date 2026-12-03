import { ONBOARDING_PATHNAME } from "./auth-paths"

/**
 * Canonical paths for the three application panels (monolith).
 * Marketing: public site. Platform: product dashboard. Admin: internal operations.
 */
export const routes = {
  marketing: {
    home: "/",
    pricing: "/pricing",
    about: "/about",
    privacy: "/privacy",
    terms: "/terms",
    /** Editorial / journal — stored in `blog_posts`; edit in Admin → Marketing → Blog. */
    blog: "/blog",
    /** Public careers / job openings — stored in `career_postings`. */
    careers: "/careers",
  },
  platform: {
    /**
     * First-run questionnaire (authenticated, outside `/app`).
     * Middleware sends users here until `users.has_completed_onboarding` is true.
     */
    onboarding: ONBOARDING_PATHNAME,
    /**
     * Canonical platform entry. Server-redirects to `dashboard`.
     * Post-login default and OAuth callback target.
     */
    root: "/app",
    /**
     * Unified workspace hub: invites, greeting, recent projects, and shortcuts.
     * First-run onboarding lives at `platform.onboarding` (before `/app`).
     */
    dashboard: "/app/dashboard",
    projects: "/app/projects",
    create: "/app/create",
    domains: "/app/domains",
    settings: "/app/settings",
    notifications: "/app/notifications",
    /** Credit Management Engine — wallet, packs, transaction history. */
    billing: "/app/billing",
    /** Template gallery (same shell as platform). */
    templates: "/templates",
    templateDetail: (slug: string) => `/templates/${slug}` as const,
  },
  admin: {
    root: "/admin",
    /** Dashboard KPIs and recent build issues. */
    overview: "/admin",
    users: "/admin/users",
    projects: "/admin/projects",
    buildJobs: "/admin/build-jobs",
    templates: "/admin/templates",
    /** Create a workspace catalog template (super-admin). */
    templatesNew: "/admin/templates/new",
    /** Runtime metadata (read-only): version, env, DB reachability. */
    system: "/admin/system",
    /** Time-series analytics (UTC buckets, period compare). */
    analytics: "/admin/analytics",
    /** CSV exports & executive summaries for operators. */
    reports: "/admin/reports",
    /** Marketing: editorial blog posts (`blog_posts`). */
    marketingBlog: "/admin/marketing/blog",
    marketingBlogNew: "/admin/marketing/blog/new",
    /** Marketing: career/job postings (`career_postings`). */
    careers: "/admin/marketing/careers",
    careersNew: "/admin/marketing/careers/new",
    /** Platform settings: form templates, etc. */
    settings: "/admin/settings",
    /** Form submissions from career applications. */
    submissions: "/admin/submissions",
  },
  auth: {
    login: "/login",
    signup: "/signup",
    verifyEmail: "/verify-email",
    forgotPassword: "/forgot-password",
    resetPassword: "/reset-password",
  },
} as const
