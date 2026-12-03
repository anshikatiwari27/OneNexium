"use client"

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query"

import {
  createProjectPageAction,
  deleteProjectPageAction,
  listProjectPagesAction,
  updateProjectPageAction,
} from "@/features/project-editor/actions/pages-actions"
import {
  deleteProjectAssetAction,
  listProjectAssetsAction,
  recordUploadedAssetAction,
} from "@/features/project-editor/actions/assets-actions"
import {
  deleteProjectSecretAction,
  listProjectSecretsAction,
  rotateProjectSecretAction,
  upsertProjectSecretAction,
} from "@/features/project-editor/actions/secrets-actions"
import {
  addProjectDomainAction,
  listProjectDomainsAction,
  provisionProjectDomainAction,
  removeProjectDomainAction,
  verifyProjectDomainAction,
} from "@/features/project-editor/actions/domains-actions"
import {
  getProjectCommerceAction,
  updateProjectCommerceAction,
} from "@/features/project-editor/actions/commerce-actions"
import {
  getProjectAuthSettingsAction,
  updateProjectAuthSettingsAction,
} from "@/features/project-editor/actions/auth-settings-actions"
import {
  archiveProjectAction,
  getProjectSettingsAction,
  restoreProjectAction,
  updateProjectSettingsAction,
} from "@/features/project-editor/actions/settings-actions"
import {
  getProjectBrandingAction,
  updateProjectBrandingAction,
} from "@/features/project-editor/actions/branding-actions"
import {
  listProjectVersionsAction,
  publishVersionAction,
} from "@/features/project-editor/actions/versions-actions"
import {
  publishProjectAction,
} from "@/features/project-editor/actions/publish-actions"
import {
  listComponentsLibraryAction,
  listSectionsLibraryAction,
} from "@/features/project-editor/actions/library-actions"
import { projectQueryKeys } from "./project-query-keys"
import type { Result } from "@/features/project-editor/actions/shared"
import type { ProjectPageDTO } from "@/server/project/pages"
import type { ProjectAssetDTO } from "@/server/project/assets"
import type {
  ProjectSecretDTO,
  SecretScope,
} from "@/server/project/secrets"
import type { ProjectDomainDTO } from "@/server/project/domains"
import type { ProjectCommerceDTO } from "@/server/project/commerce"
import type {
  AuthProviderFlags,
  ProjectAuthSettingsDTO,
} from "@/server/project/auth-settings"
import type {
  AppVisibility,
  ProjectSettingsDTO,
} from "@/server/project/settings"
import type { ProjectBrandingDTO } from "@/server/project/branding"
import type { ProjectVersionDTO } from "@/server/project/versions"
import type { ComponentLibraryItem } from "@/server/project/components-library"
import type { SectionLibraryItem } from "@/server/project/sections-library"

function unwrap<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(r.error)
  return r.data
}

// -------- Pages ----------------------------------------------------------
export function useProjectPages(projectId: string): UseQueryResult<ProjectPageDTO[]> {
  return useQuery({
    queryKey: projectQueryKeys.pages(projectId),
    queryFn: async () => unwrap(await listProjectPagesAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useCreateProjectPage(projectId: string): UseMutationResult<
  ProjectPageDTO,
  Error,
  { route: string; title?: string | null; componentName?: string | null }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await createProjectPageAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.pages(projectId) })
    },
  })
}

export function useUpdateProjectPage(projectId: string): UseMutationResult<
  ProjectPageDTO,
  Error,
  {
    pageId: string
    route?: string
    title?: string | null
    isPublished?: boolean
    seoMeta?: ProjectPageDTO["seoMeta"]
  }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await updateProjectPageAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.pages(projectId) })
    },
  })
}

export function useDeleteProjectPage(projectId: string): UseMutationResult<
  { id: string },
  Error,
  { pageId: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await deleteProjectPageAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.pages(projectId) })
    },
  })
}

// -------- Assets ---------------------------------------------------------
export function useProjectAssets(projectId: string): UseQueryResult<ProjectAssetDTO[]> {
  return useQuery({
    queryKey: projectQueryKeys.assets(projectId),
    queryFn: async () => unwrap(await listProjectAssetsAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useDeleteProjectAsset(projectId: string): UseMutationResult<
  { id: string },
  Error,
  { assetId: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await deleteProjectAssetAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.assets(projectId) })
    },
  })
}

export type PresignedAssetUploadResponse = {
  ok: true
  data: {
    id: string
    s3Key: string
    uploadUrl: string
    expiresInSeconds: number
    headers: Record<string, string>
    maxBytes: number
  }
}

export async function uploadProjectAsset(
  projectId: string,
  file: File,
): Promise<ProjectAssetDTO> {
  const presignRes = await fetch(
    `/api/projects/${projectId}/assets/upload-url`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: file.name,
        contentType: file.type || "application/octet-stream",
        bytes: file.size,
      }),
    },
  )
  if (!presignRes.ok) {
    const err = await presignRes.json().catch(() => ({}))
    throw new Error(err?.error ?? "Failed to create upload URL")
  }
  const payload = (await presignRes.json()) as PresignedAssetUploadResponse
  const { id, s3Key, uploadUrl, headers } = payload.data

  const put = await fetch(uploadUrl, {
    method: "PUT",
    headers,
    body: file,
  })
  if (!put.ok) {
    throw new Error(`Upload failed: ${put.status} ${put.statusText}`)
  }

  const recorded = await recordUploadedAssetAction({
    projectId,
    id,
    s3Key,
    name: file.name,
    contentType: file.type || "application/octet-stream",
    bytes: file.size,
  })
  return unwrap(recorded)
}

// -------- Secrets --------------------------------------------------------
export function useProjectSecrets(projectId: string): UseQueryResult<ProjectSecretDTO[]> {
  return useQuery({
    queryKey: projectQueryKeys.secrets(projectId),
    queryFn: async () => unwrap(await listProjectSecretsAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useUpsertProjectSecret(projectId: string): UseMutationResult<
  ProjectSecretDTO,
  Error,
  { key: string; value: string; scope?: SecretScope }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await upsertProjectSecretAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.secrets(projectId) })
    },
  })
}

export function useRotateProjectSecret(projectId: string): UseMutationResult<
  ProjectSecretDTO,
  Error,
  { secretId: string; newValue: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await rotateProjectSecretAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.secrets(projectId) })
    },
  })
}

export function useDeleteProjectSecret(projectId: string): UseMutationResult<
  { id: string },
  Error,
  { secretId: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await deleteProjectSecretAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.secrets(projectId) })
    },
  })
}

// -------- Domains --------------------------------------------------------
export function useProjectDomains(projectId: string): UseQueryResult<ProjectDomainDTO[]> {
  return useQuery({
    queryKey: projectQueryKeys.domains(projectId),
    queryFn: async () => unwrap(await listProjectDomainsAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useAddProjectDomain(projectId: string): UseMutationResult<
  ProjectDomainDTO,
  Error,
  { domain: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await addProjectDomainAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.domains(projectId) })
    },
  })
}

export function useVerifyProjectDomain(projectId: string): UseMutationResult<
  ProjectDomainDTO,
  Error,
  { domainId: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await verifyProjectDomainAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.domains(projectId) })
    },
  })
}

export function useRemoveProjectDomain(projectId: string): UseMutationResult<
  { id: string },
  Error,
  { domainId: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await removeProjectDomainAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.domains(projectId) })
    },
  })
}

export function useProvisionProjectDomain(projectId: string): UseMutationResult<
  ProjectDomainDTO,
  Error,
  { domainId: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await provisionProjectDomainAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.domains(projectId) })
    },
  })
}

/**
 * Poll `/api/.../domains/:id/status` while the domain is mid-setup or SSL is still
 * pending. Uses a shorter interval during ACM validation (`sslStatus === "pending"`)
 * so we pick up ISSUED → `live` soon after deploy updates the row.
 */
export function useProjectDomainStatus(
  projectId: string,
  domainId: string | null,
  currentStatus: ProjectDomainDTO["status"] | null,
  currentSslStatus?: ProjectDomainDTO["sslStatus"] | null,
): UseQueryResult<ProjectDomainDTO> {
  return useQuery({
    queryKey:
      domainId !== null
        ? projectQueryKeys.domainStatus(projectId, domainId)
        : ["project-editor", projectId, "domains", "status", "_idle"],
    queryFn: async () => {
      if (!domainId) throw new Error("Missing domain id")
      const res = await fetch(
        `/api/projects/${projectId}/domains/${domainId}/status`,
        { method: "GET" },
      )
      const body = (await res.json()) as
        | { ok: true; data: ProjectDomainDTO }
        | { ok: false; error: string }
      if (!body.ok) throw new Error(body.error)
      return body.data
    },
    enabled: Boolean(projectId && domainId),
    refetchInterval: (query) => {
      const d = query.state.data
      const status = d?.status ?? currentStatus
      const ssl = d?.sslStatus ?? currentSslStatus
      const poll =
        status === "pending" ||
        status === "verifying" ||
        status === "verified" ||
        ssl === "pending"
      if (!poll) return false
      return ssl === "pending" ? 15_000 : 30_000
    },
  })
}

// -------- Commerce -------------------------------------------------------
export function useProjectCommerce(projectId: string): UseQueryResult<ProjectCommerceDTO> {
  return useQuery({
    queryKey: projectQueryKeys.commerce(projectId),
    queryFn: async () => unwrap(await getProjectCommerceAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useUpdateProjectCommerce(projectId: string): UseMutationResult<
  ProjectCommerceDTO,
  Error,
  {
    enabled?: boolean
    currency?: string
    stripePublishableKeyRef?: string | null
    stripeSecretKeyRef?: string | null
  }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await updateProjectCommerceAction({ projectId, ...input })),
    onSuccess: (data) => {
      qc.setQueryData(projectQueryKeys.commerce(projectId), data)
    },
  })
}

// -------- Auth settings --------------------------------------------------
export function useProjectAuthSettings(
  projectId: string,
): UseQueryResult<ProjectAuthSettingsDTO> {
  return useQuery({
    queryKey: projectQueryKeys.authSettings(projectId),
    queryFn: async () =>
      unwrap(await getProjectAuthSettingsAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useUpdateProjectAuthSettings(
  projectId: string,
): UseMutationResult<
  ProjectAuthSettingsDTO,
  Error,
  {
    enabled?: boolean
    providers?: AuthProviderFlags
    emailFromDomain?: string | null
    allowSignup?: boolean
  }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await updateProjectAuthSettingsAction({ projectId, ...input })),
    onSuccess: (data) => {
      qc.setQueryData(projectQueryKeys.authSettings(projectId), data)
    },
  })
}

// -------- Settings -------------------------------------------------------
export function useProjectSettings(projectId: string): UseQueryResult<ProjectSettingsDTO> {
  return useQuery({
    queryKey: projectQueryKeys.settings(projectId),
    queryFn: async () => unwrap(await getProjectSettingsAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useUpdateProjectSettings(projectId: string): UseMutationResult<
  ProjectSettingsDTO,
  Error,
  {
    name?: string
    description?: string
    appVisibility?: AppVisibility
    seoTitle?: string | null
    seoDescription?: string | null
    ogImageKey?: string | null
    analyticsId?: string | null
    allowIndexing?: boolean
  }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await updateProjectSettingsAction({ projectId, ...input })),
    onSuccess: (data) => {
      qc.setQueryData(projectQueryKeys.settings(projectId), data)
    },
  })
}

export function useArchiveProject(projectId: string): UseMutationResult<
  { id: string },
  Error,
  void
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await archiveProjectAction({ projectId })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.scope(projectId) })
    },
  })
}

export function useRestoreProject(projectId: string): UseMutationResult<
  { id: string },
  Error,
  void
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () => unwrap(await restoreProjectAction({ projectId })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.scope(projectId) })
    },
  })
}

// -------- Branding -------------------------------------------------------
export function useProjectBranding(projectId: string): UseQueryResult<ProjectBrandingDTO> {
  return useQuery({
    queryKey: projectQueryKeys.branding(projectId),
    queryFn: async () => unwrap(await getProjectBrandingAction({ projectId })),
    enabled: Boolean(projectId),
  })
}

export function useUpdateProjectBranding(projectId: string): UseMutationResult<
  ProjectBrandingDTO,
  Error,
  {
    primaryColor?: string | null
    secondaryColor?: string | null
    accentColor?: string | null
    fontFamily?: string | null
    logoAssetKey?: string | null
    faviconAssetKey?: string | null
  }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await updateProjectBrandingAction({ projectId, ...input })),
    onSuccess: (data) => {
      qc.setQueryData(projectQueryKeys.branding(projectId), data)
    },
  })
}

// -------- Versions -------------------------------------------------------
export function useProjectVersions(
  projectId: string,
  opts?: { limit?: number },
): UseQueryResult<ProjectVersionDTO[]> {
  return useQuery({
    queryKey: projectQueryKeys.versions(projectId),
    queryFn: async () =>
      unwrap(await listProjectVersionsAction({ projectId, limit: opts?.limit })),
    enabled: Boolean(projectId),
  })
}

export function usePublishVersion(projectId: string): UseMutationResult<
  { ok: boolean; productionUrl?: string },
  Error,
  { buildJobId: string }
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input) =>
      unwrap(await publishVersionAction({ projectId, ...input })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.versions(projectId) })
      void qc.invalidateQueries({ queryKey: projectQueryKeys.scope(projectId) })
    },
  })
}

export function usePublishProject(projectId: string): UseMutationResult<
  { productionUrl: string },
  Error,
  void
> {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async () =>
      unwrap(await publishProjectAction({ projectId })),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectQueryKeys.versions(projectId) })
      void qc.invalidateQueries({ queryKey: projectQueryKeys.scope(projectId) })
    },
  })
}

// -------- Libraries ------------------------------------------------------
export function useComponentsLibrary(
  projectId: string,
): UseQueryResult<ComponentLibraryItem[]> {
  return useQuery({
    queryKey: projectQueryKeys.componentsLibrary(projectId),
    queryFn: async () =>
      unwrap(await listComponentsLibraryAction({ projectId })),
    enabled: Boolean(projectId),
    staleTime: 5 * 60 * 1000,
  })
}

export function useSectionsLibrary(
  projectId: string,
): UseQueryResult<SectionLibraryItem[]> {
  return useQuery({
    queryKey: projectQueryKeys.sectionsLibrary(projectId),
    queryFn: async () => unwrap(await listSectionsLibraryAction({ projectId })),
    enabled: Boolean(projectId),
    staleTime: 5 * 60 * 1000,
  })
}

// -------- Download -------------------------------------------------------
export function useDownloadProject(projectId: string): UseMutationResult<
  void,
  Error,
  void
> {
  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/download`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(
          (body as { error?: string }).error ?? `Download failed (${res.status})`,
        )
      }
      const blob = await res.blob()
      const disposition = res.headers.get("Content-Disposition") ?? ""
      const match = /filename="?([^"]+)"?/.exec(disposition)
      const fileName = match?.[1] ?? "project.zip"

      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = fileName
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    },
  })
}
