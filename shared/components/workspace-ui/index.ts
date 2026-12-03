/**
 * Canonical workspace UI primitives.
 *
 * Every post-login page (Dashboard, Projects, Templates, Settings,
 * Create) MUST compose its layout from these primitives. Do not add
 * `mx-auto`, `max-w-*`, or custom eyebrow/heading markup in feature
 * pages — extend a primitive here instead.
 */

export { PageShell, type PageShellProps, type PageShellWidth } from "./page-shell"
export { PageHeader, type PageHeaderProps } from "./page-header"
export { SectionHeading, type SectionHeadingProps } from "./section-heading"
export { PrimaryAction, type PrimaryActionProps } from "./primary-action"
export { PageLoading, type PageLoadingProps } from "./page-loading"
export {
  WorkspaceQuickActions,
  type WorkspaceQuickActionsPreset,
  type WorkspaceQuickActionsProps,
} from "./workspace-quick-actions"
