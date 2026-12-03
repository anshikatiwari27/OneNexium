/** Filters for the paginated projects grid (API shape — not the UI `"shared"` tab). */
export type WorkspaceProjectsPageFilters = {
  search: string
  /** Row `status` column, or all rows */
  status: "all" | "active" | "archived" | "generating"
  /** `shared` = only projects where the user is not the owner */
  scope: "all" | "shared"
}

/** Stable TanStack Query keys for the workspace domain. */
export const workspaceQueryKeys = {
  root: ["workspace"] as const,
  /** Prefix — invalidate to refresh every projects-* query */
  projectsDomain: () => [...workspaceQueryKeys.root, "projects"] as const,
  projectsRollup: () => [...workspaceQueryKeys.root, "projects", "rollup"] as const,
  projectsPage: (f: WorkspaceProjectsPageFilters) =>
    [...workspaceQueryKeys.root, "projects", "page", f] as const,
  projectsNavbar: (search: string) =>
    [...workspaceQueryKeys.root, "projects", "navbar", search] as const,
  projectsOwned: () => [...workspaceQueryKeys.root, "projects", "owned"] as const,
  /** Owner ∪ editor (where user may send invites) — Settings team tab + invite flows */
  projectsInviteEligible: () =>
    [...workspaceQueryKeys.root, "projects", "inviteEligible"] as const,
  projectsRecent: (limit: number) =>
    [...workspaceQueryKeys.root, "projects", "recent", limit] as const,
  project: (id: string) => [...workspaceQueryKeys.root, "project", id] as const,
  projectMessages: (projectId: string) =>
    [...workspaceQueryKeys.root, "projectMessages", projectId] as const,
  workspaceUser: () => [...workspaceQueryKeys.root, "workspaceUser"] as const,
  /** Full profile row for Settings → Profile (email verification, metadata, onboarding snapshot). */
  profileSettings: () => [...workspaceQueryKeys.root, "profileSettings"] as const,
  /** Pre-delete counts for Settings → Account danger zone. */
  accountDeletionSummary: () =>
    [...workspaceQueryKeys.root, "accountDeletionSummary"] as const,
  myInvites: () => [...workspaceQueryKeys.root, "myInvites"] as const,
  /** Pending invites the user can cancel (projects they own or edit as editor). */
  outgoingTeamInvites: () => [...workspaceQueryKeys.root, "outgoingTeamInvites"] as const,
  /** Settings → Team: roster + pending for one project. */
  teamManagement: (projectId: string) =>
    [...workspaceQueryKeys.root, "teamManagement", projectId] as const,
  aiChatMessages: (chatId: string) =>
    [...workspaceQueryKeys.root, "aiChatMessages", chatId] as const,
}
