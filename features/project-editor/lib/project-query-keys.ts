/**
 * Stable TanStack Query keys for the project editor sidebar panels. Each panel
 * owns its own cache slice so invalidating pages (for example) does not blow
 * away the assets or domains lists.
 */
export const projectQueryKeys = {
  root: ["project-editor"] as const,
  scope: (projectId: string) =>
    [...projectQueryKeys.root, projectId] as const,

  pages: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "pages"] as const,

  assets: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "assets"] as const,

  secrets: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "secrets"] as const,

  domains: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "domains"] as const,
  domainStatus: (projectId: string, domainId: string) =>
    [...projectQueryKeys.domains(projectId), "status", domainId] as const,

  commerce: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "commerce"] as const,

  authSettings: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "auth-settings"] as const,

  settings: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "settings"] as const,

  branding: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "branding"] as const,

  versions: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "versions"] as const,

  componentsLibrary: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "components-library"] as const,

  sectionsLibrary: (projectId: string) =>
    [...projectQueryKeys.scope(projectId), "sections-library"] as const,
}

export type ProjectQueryKeyOwner = keyof typeof projectQueryKeys
