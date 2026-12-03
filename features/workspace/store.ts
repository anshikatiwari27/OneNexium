"use client"

import { useCallback, useMemo } from "react"
import { useSession } from "next-auth/react"
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query"

import {
  workspaceQueryKeys,
  type WorkspaceProjectsPageFilters,
} from "@/features/workspace/query-keys"
import {
  acceptTeamInviteAction,
  completeOnboardingAction,
  createProjectAction,
  declineTeamInviteAction,
  deleteProjectAction,
  getProjectAction,
  getProjectWorkspaceRollupAction,
  getAccountDeletionSummaryAction,
  getMyProfileSettingsAction,
  getTeamManagementBundleAction,
  getWorkspaceUserAction,
  listOutgoingPendingInvitesAction,
  listAiChatMessagesAction,
  listMyInvitesAction,
  listInviteEligibleProjectsPageAction,
  listProjectsPageAction,
  listProjectMessagesAction,
  renameProjectAction,
  sendProjectMessageAction,
} from "@/features/workspace/actions/workspace-actions"
import type {
  BuilderContext,
  BuilderMode,
  ProjectChatMessage,
  WorkspaceProject,
  WorkspaceUser,
} from "@/features/workspace/types"

const PROJECT_MESSAGE_PAGE = 40
const AI_CHAT_PAGE = 40

const PROJECT_GRID_PAGE_SIZE = 24
const PROJECT_NAVBAR_PAGE_SIZE = 30

function mapProject(p: {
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
  builderMode?: string | null
  builderContext?: Record<string, unknown> | null
}): WorkspaceProject {
  const VALID_BUILDER_MODES = ["asking", "ask_complete", "planning", "plan_complete", "building", "done"] as const
  const rawMode = p.builderMode
  const builderMode: BuilderMode | null = rawMode && (VALID_BUILDER_MODES as readonly string[]).includes(rawMode)
    ? (rawMode as BuilderMode)
    : null
  const builderContext: BuilderContext | null = (p.builderContext as BuilderContext | null) ?? null
  return { ...p, builderMode, builderContext }
}

/** Invalidate every TanStack query under `workspace` → `projects` (lists, invite picker, navbar, …). */
export async function invalidateAllWorkspaceProjectQueries(
  qc: ReturnType<typeof useQueryClient>,
) {
  await qc.invalidateQueries({ queryKey: workspaceQueryKeys.projectsDomain() })
}

export async function invalidateProfileSettingsQuery(
  qc: ReturnType<typeof useQueryClient>,
) {
  await qc.invalidateQueries({ queryKey: workspaceQueryKeys.profileSettings() })
}

/** Team tab, invites, and per-project roster — call after invite / accept / decline / role / remove. */
export async function invalidateWorkspaceTeamQueries(
  qc: ReturnType<typeof useQueryClient>,
  opts?: { projectId?: string | null },
) {
  await qc.invalidateQueries({ queryKey: workspaceQueryKeys.myInvites() })
  await qc.invalidateQueries({ queryKey: workspaceQueryKeys.outgoingTeamInvites() })
  if (opts?.projectId) {
    await qc.invalidateQueries({
      queryKey: workspaceQueryKeys.teamManagement(opts.projectId),
    })
  } else {
    await qc.invalidateQueries({
      predicate: (q) =>
        Array.isArray(q.queryKey) &&
        q.queryKey[0] === "workspace" &&
        q.queryKey[1] === "teamManagement",
    })
  }
  await invalidateAllWorkspaceProjectQueries(qc)
}

/** Account-wide totals for subtitles (not affected by grid search / filters). */
export function useProjectWorkspaceRollup():
  | { total: number; sharedWithYou: number }
  | undefined {
  const { status } = useSession()
  const q = useQuery({
    queryKey: workspaceQueryKeys.projectsRollup(),
    queryFn: async () => {
      const r = await getProjectWorkspaceRollupAction()
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    enabled: status === "authenticated",
  })

  if (status === "loading") return undefined
  if (status !== "authenticated") return { total: 0, sharedWithYou: 0 }
  if (q.isPending && !q.data) return undefined
  if (q.isError || !q.data) return { total: 0, sharedWithYou: 0 }
  return q.data
}

/** Paginated projects grid (server-side search, status, and shared scope). */
export function useWorkspaceProjectsPageInfinite(
  filters: WorkspaceProjectsPageFilters,
): {
  projects: WorkspaceProject[] | undefined
  fetchNextPage: () => void
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isPending: boolean
} {
  const { status } = useSession()
  const enabled = status === "authenticated"

  const q = useInfiniteQuery({
    queryKey: workspaceQueryKeys.projectsPage(filters),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const r = await listProjectsPageAction({
        cursor: pageParam,
        limit: PROJECT_GRID_PAGE_SIZE,
        search: filters.search,
        status: filters.status,
        scope: filters.scope,
        includeRollup: false,
      })
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  })

  const projects = useMemo((): WorkspaceProject[] | undefined => {
    if (status === "loading") return undefined
    if (status !== "authenticated") return []
    if (q.isPending && !q.data) return undefined
    if (q.isError) return []
    return q.data?.pages.flatMap((p) => p.items.map(mapProject)) ?? []
  }, [q.data, q.isError, q.isPending, status])

  return {
    projects,
    fetchNextPage: () => {
      if (!q.hasNextPage || q.isFetchingNextPage) return
      void q.fetchNextPage()
    },
    hasNextPage: Boolean(q.hasNextPage),
    isFetchingNextPage: q.isFetchingNextPage,
    isPending: q.isPending,
  }
}

/** Most recently edited projects — single bounded request for dashboard / hub. */
export function useRecentWorkspaceProjects(
  limit: number,
): WorkspaceProject[] | undefined {
  const { status } = useSession()
  const q = useQuery({
    queryKey: workspaceQueryKeys.projectsRecent(limit),
    queryFn: async () => {
      const r = await listProjectsPageAction({
        cursor: null,
        limit,
        search: "",
        status: "all",
        scope: "all",
        includeRollup: false,
      })
      if (!r.ok) throw new Error(r.error)
      return r.data.items.map(mapProject)
    },
    enabled: status === "authenticated",
  })

  if (status === "loading") return undefined
  if (status !== "authenticated") return []
  if (q.isPending && !q.data) return undefined
  if (q.isError) return []
  return q.data ?? []
}

const INVITE_ELIGIBLE_PROJECT_PAGE_SIZE = 40

/**
 * Projects where the current user may send invites (owner, or **editor** on a shared project).
 * Paginated for the Settings → Team picker.
 */
export function useInviteEligibleWorkspaceProjects(options?: {
  enabled?: boolean
}): {
  projects: WorkspaceProject[] | undefined
  fetchNextPage: () => void
  hasNextPage: boolean
  isFetchingNextPage: boolean
} {
  const { status } = useSession()
  const enabled = (options?.enabled ?? true) && status === "authenticated"
  const q = useInfiniteQuery({
    queryKey: workspaceQueryKeys.projectsInviteEligible(),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const r = await listInviteEligibleProjectsPageAction({
        cursor: pageParam,
        limit: INVITE_ELIGIBLE_PROJECT_PAGE_SIZE,
      })
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  })

  const projects = useMemo((): WorkspaceProject[] | undefined => {
    if (status === "loading") return undefined
    if (status !== "authenticated") return []
    if (q.isPending && !q.data) return undefined
    if (q.isError) return []
    return q.data?.pages.flatMap((p) => p.items.map(mapProject)) ?? []
  }, [q.data, q.isError, q.isPending, status])

  return {
    projects,
    fetchNextPage: () => {
      if (!q.hasNextPage || q.isFetchingNextPage) return
      void q.fetchNextPage()
    },
    hasNextPage: Boolean(q.hasNextPage),
    isFetchingNextPage: q.isFetchingNextPage,
  }
}

/** Navbar project search — cursor-paginated, debounced `search` in the parent. */
export function useNavbarProjectsInfinite(debouncedSearch: string): {
  projects: WorkspaceProject[] | undefined
  fetchNextPage: () => void
  hasNextPage: boolean
  isFetchingNextPage: boolean
  isPending: boolean
} {
  const { status } = useSession()
  const q = useInfiniteQuery({
    queryKey: workspaceQueryKeys.projectsNavbar(debouncedSearch),
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const r = await listProjectsPageAction({
        cursor: pageParam,
        limit: PROJECT_NAVBAR_PAGE_SIZE,
        search: debouncedSearch,
        status: "all",
        scope: "all",
        includeRollup: false,
      })
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    getNextPageParam: (last) => last.nextCursor,
    enabled: status === "authenticated",
  })

  const projects = useMemo((): WorkspaceProject[] | undefined => {
    if (status === "loading") return undefined
    if (status !== "authenticated") return []
    if (q.isPending && !q.data) return undefined
    if (q.isError) return []
    return q.data?.pages.flatMap((p) => p.items.map(mapProject)) ?? []
  }, [q.data, q.isError, q.isPending, status])

  return {
    projects,
    fetchNextPage: () => {
      if (!q.hasNextPage || q.isFetchingNextPage) return
      void q.fetchNextPage()
    },
    hasNextPage: Boolean(q.hasNextPage),
    isFetchingNextPage: q.isFetchingNextPage,
    isPending: q.isPending,
  }
}

export function useWorkspaceProject(
  projectId: string | undefined,
): WorkspaceProject | null | undefined {
  const { status } = useSession()
  const q = useQuery({
    queryKey: projectId
      ? workspaceQueryKeys.project(projectId)
      : [...workspaceQueryKeys.root, "project", "idle"],
    queryFn: async () => {
      const r = await getProjectAction(projectId!)
      if (!r.ok) throw new Error(r.error)
      return mapProject(r.data)
    },
    enabled: Boolean(projectId) && status === "authenticated",
    /**
     * While the first build runs server-side, refetch so the nav / preview / chat
     * unlock when status flips. Also refetch if the first fetch is still in flight
     * so a fast redirect from bootstrap does not sit on a stale `undefined` row.
     */
    refetchInterval: (q) => {
      const s = q.state.data?.status
      if (s === "generating" || s === "building") return 2500
      if (q.state.data === undefined && q.state.fetchStatus === "fetching") {
        return 2500
      }
      return false
    },
  })

  if (projectId === undefined) return undefined
  if (status === "loading") return undefined
  if (status !== "authenticated") return null
  if (q.isPending && !q.data) return undefined
  if (q.isError) return null
  return q.data ?? null
}

export function useProjectMessages(
  projectId: string | undefined,
  options?: { pollIntervalMs?: number | false },
): {
  messages: ProjectChatMessage[] | undefined
  loadOlder: () => void
  hasOlder: boolean
  loadingOlder: boolean
} {
  const { status } = useSession()
  const enabled = Boolean(projectId) && status === "authenticated"

  const q = useInfiniteQuery({
    queryKey: projectId
      ? workspaceQueryKeys.projectMessages(projectId)
      : [...workspaceQueryKeys.root, "projectMessages", "idle"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const r = await listProjectMessagesAction(projectId!, pageParam, PROJECT_MESSAGE_PAGE)
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled,
    refetchInterval:
      typeof options?.pollIntervalMs === "number" ? options.pollIntervalMs : false,
  })

  const messages = useMemo((): ProjectChatMessage[] | undefined => {
    if (status === "loading") return undefined
    if (!projectId) return undefined
    if (status !== "authenticated") return undefined
    if (q.isPending && !q.data) return undefined
    if (q.isError) return []
    if (!q.data?.pages.length) return []
    return q.data.pages
      .slice()
      .reverse()
      .flatMap((p) => p.items)
  }, [projectId, q.data, q.isError, q.isPending, status])

  const loadOlder = useCallback(() => {
    if (!q.hasNextPage || q.isFetchingNextPage) return
    void q.fetchNextPage()
  }, [q])

  return {
    messages,
    loadOlder,
    hasOlder: Boolean(q.hasNextPage),
    loadingOlder: q.isFetchingNextPage,
  }
}

/** Full profile row for Settings → Profile (enabled only while the tab is active). */
export function useProfileSettings(options: { enabled: boolean }) {
  const { status } = useSession()
  return useQuery({
    queryKey: workspaceQueryKeys.profileSettings(),
    queryFn: async () => {
      const r = await getMyProfileSettingsAction()
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    enabled: status === "authenticated" && options.enabled,
    staleTime: 60_000,
  })
}

/** Pre-delete workspace counts for Settings → Account (e.g. while delete dialog is open). */
export function useAccountDeletionSummary(options: { enabled: boolean }) {
  const { status } = useSession()
  return useQuery({
    queryKey: workspaceQueryKeys.accountDeletionSummary(),
    queryFn: async () => {
      const r = await getAccountDeletionSummaryAction()
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    enabled: status === "authenticated" && options.enabled,
    staleTime: 30_000,
  })
}

export function useOutgoingTeamInvites(options: { enabled: boolean }) {
  const { status } = useSession()
  return useQuery({
    queryKey: workspaceQueryKeys.outgoingTeamInvites(),
    queryFn: async () => {
      const r = await listOutgoingPendingInvitesAction()
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    enabled: status === "authenticated" && options.enabled,
    staleTime: 20_000,
  })
}

export function useTeamManagementBundle(
  projectId: string | null,
  options: { enabled: boolean },
) {
  const { status } = useSession()
  return useQuery({
    queryKey: projectId
      ? workspaceQueryKeys.teamManagement(projectId)
      : ([...workspaceQueryKeys.root, "teamManagement", "idle"] as const),
    queryFn: async () => {
      const r = await getTeamManagementBundleAction(projectId!)
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    enabled: Boolean(projectId) && status === "authenticated" && options.enabled,
    staleTime: 20_000,
  })
}

export function useWorkspaceUser(): WorkspaceUser | null | undefined {
  const { data: session, status } = useSession()
  const q = useQuery({
    queryKey: workspaceQueryKeys.workspaceUser(),
    queryFn: async () => {
      const r = await getWorkspaceUserAction()
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    enabled: status === "authenticated" && Boolean(session?.user),
  })

  if (status === "loading") return undefined
  if (!session?.user) return null
  if (q.isPending && !q.data) return undefined
  if (q.isError || !q.data) return null
  return {
    _id: q.data.id,
    name: q.data.name,
    email: q.data.email,
    hasCompletedOnboarding: q.data.hasCompletedOnboarding,
  }
}

export function useCreateProject() {
  const qc = useQueryClient()
  return useCallback(
    async (input: {
      name: string
      description: string
      prompt: string
      visibility: "public" | "private"
      templateId?: string | null
    }) => {
      const r = await createProjectAction(input)
      if (!r.ok) {
        throw new Error(r.error)
      }
      await invalidateAllWorkspaceProjectQueries(qc)
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.projectsRollup() })
      return r.data
    },
    [qc],
  )
}

export function useRemoveProject() {
  const qc = useQueryClient()
  return useCallback(
    async (projectId: string) => {
      const r = await deleteProjectAction(projectId)
      if (!r.ok) {
        throw new Error(r.error)
      }
      await invalidateAllWorkspaceProjectQueries(qc)
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.projectsRollup() })
      await qc.removeQueries({ queryKey: workspaceQueryKeys.project(projectId) })
      await qc.removeQueries({ queryKey: workspaceQueryKeys.projectMessages(projectId) })
    },
    [qc],
  )
}

export function useRenameProject() {
  const qc = useQueryClient()
  return useCallback(
    async (projectId: string, name: string) => {
      const r = await renameProjectAction(projectId, name)
      if (!r.ok) {
        throw new Error(r.error)
      }
      await invalidateAllWorkspaceProjectQueries(qc)
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.projectsRollup() })
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.project(projectId) })
    },
    [qc],
  )
}

export function useSendProjectMessage() {
  const qc = useQueryClient()
  return useCallback(
    async (projectId: string, content: string) => {
      const r = await sendProjectMessageAction(projectId, content)
      if (!r.ok) {
        throw new Error(r.error)
      }
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.projectMessages(projectId) })
      await invalidateAllWorkspaceProjectQueries(qc)
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.projectsRollup() })
    },
    [qc],
  )
}

export function useCompleteOnboarding() {
  const qc = useQueryClient()
  const { update } = useSession()
  return useCallback(
    async (meta: {
      displayName: string
      role: string
      goal: string
      businessName?: string | undefined
      industry?: string | undefined
      description?: string | undefined
      brandColor?: string | undefined
      fontStyle?: string | undefined
    }) => {
      const r = await completeOnboardingAction(meta)
      if (!r.ok) {
        throw new Error(r.error)
      }
      await update({ hasCompletedOnboarding: true })
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.workspaceUser() })
    },
    [qc, update],
  )
}

export type MyInvite = {
  _id: string
  projectId: string
  projectName: string
  inviterName: string
  role: "editor" | "viewer"
  email: string
}

export function useMyInvites(options?: { enabled?: boolean }): MyInvite[] | undefined {
  const { status } = useSession()
  const enabled = (options?.enabled ?? true) && status === "authenticated"
  const q = useQuery({
    queryKey: workspaceQueryKeys.myInvites(),
    queryFn: async () => {
      const r = await listMyInvitesAction()
      if (!r.ok) throw new Error(r.error)
      return r.data.map((i) => ({
        _id: i._id,
        projectId: i.projectId,
        projectName: i.projectName,
        inviterName: i.inviterName,
        role: i.role,
        email: i.email,
      }))
    },
    enabled,
  })

  if (status === "loading") return undefined
  if (status !== "authenticated") return []
  if (q.isPending && !q.data) return undefined
  if (q.isError) return []
  return q.data ?? []
}

export function useAcceptInvite() {
  const qc = useQueryClient()
  return useCallback(
    async (inviteId: string) => {
      const r = await acceptTeamInviteAction(inviteId)
      if (!r.ok) {
        throw new Error(r.error)
      }
      await invalidateWorkspaceTeamQueries(qc)
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.projectsRollup() })
      return r.data
    },
    [qc],
  )
}

export function useDeclineInvite() {
  const qc = useQueryClient()
  return useCallback(
    async (inviteId: string) => {
      const r = await declineTeamInviteAction(inviteId)
      if (!r.ok) {
        throw new Error(r.error)
      }
      await invalidateWorkspaceTeamQueries(qc)
    },
    [qc],
  )
}

export type AiChatMessageItem = {
  _id: string
  role: "user" | "assistant"
  content: string
}

export function useAiChatMessagesInfinite(
  chatId: string | null,
  panelOpen: boolean,
): {
  messages: AiChatMessageItem[] | undefined
  refresh: () => Promise<void>
} {
  const { status } = useSession()
  const qc = useQueryClient()
  const enabled = Boolean(chatId) && panelOpen && status === "authenticated"

  const q = useInfiniteQuery({
    queryKey: chatId
      ? workspaceQueryKeys.aiChatMessages(chatId)
      : [...workspaceQueryKeys.root, "aiChatMessages", "idle"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const r = await listAiChatMessagesAction(chatId!, pageParam, AI_CHAT_PAGE)
      if (!r.ok) throw new Error(r.error)
      return r.data
    },
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    enabled,
  })

  const messages = useMemo((): AiChatMessageItem[] | undefined => {
    if (!chatId || !panelOpen) return undefined
    if (status === "loading") return undefined
    if (status !== "authenticated") return []
    if (q.isPending && !q.data) return undefined
    if (q.isError) return []
    if (!q.data?.pages.length) return []
    return q.data.pages
      .slice()
      .reverse()
      .flatMap((p) =>
        p.items.map((m) => ({
          _id: m._id,
          role: m.role,
          content: m.content,
        })),
      )
  }, [chatId, panelOpen, q.data, q.isError, q.isPending, status])

  const refresh = useCallback(async () => {
    if (!chatId) return
    await qc.invalidateQueries({ queryKey: workspaceQueryKeys.aiChatMessages(chatId) })
  }, [chatId, qc])

  return { messages, refresh }
}
