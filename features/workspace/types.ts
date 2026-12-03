/**
 * Client-side workspace shapes aligned with Postgres-backed APIs.
 */
export type BuilderMode =
  | "asking"
  | "ask_complete"
  | "planning"
  | "plan_complete"
  | "building"
  | "done"

export type BuilderPlan = {
  pages: Array<{ route: string; name: string; description: string }>
  components: string[]
  styling: { colorScheme: string; fontStyle: string; layout: string }
  features: string[]
  techDecisions: string[]
}

export type BuilderContext = {
  questions?: Array<{ question: string; answer: string }>
  requirementsSummary?: string
  plan?: BuilderPlan
}

export type WorkspaceProject = {
  _id: string
  name: string
  description: string
  prompt: string
  visibility: "public" | "private"
  status: "active" | "generating" | "archived" | "building" | "failed" | "live" | "preview_ready"
  lastEditedAt: number
  _teamRole: "owner" | "editor" | "viewer"
  productionUrl?: string | null
  previewUrl?: string | null
  subdomain?: string | null
  previewBuildJobId?: string | null
  liveBuildJobId?: string | null
  builderMode?: BuilderMode | null
  builderContext?: BuilderContext | null
}

export type WorkspaceUser = {
  _id: string
  name: string
  email: string
  hasCompletedOnboarding: boolean
}

/** Settings → Profile tab (server-backed, ISO date strings). */
export type { ProfileSettingsDTO as ProfileSettings } from "@/server/workspace/user-profile"

/** Settings → Account: workspace counts before permanent deletion. */
export type { AccountDeletionImpact as AccountDeletionSummary } from "@/server/workspace/account-deletion"

export type ProjectChatMessage = {
  _id: string
  role: "user" | "assistant"
  body: string
  createdAt: number
}

/** Alias for ported components that imported `Doc<"projects">` */
export type ProjectDoc = WorkspaceProject
