import { routes } from "@/config/routes"

const uuidRe =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Type-safe path builders for admin entity screens. Rejects non-UUID ids so
 * generated URLs are never used with garbage params.
 */
export function adminUserPath(id: string): string {
  if (!uuidRe.test(id)) {
    return routes.admin.users
  }
  return `/admin/users/${encodeURIComponent(id)}`
}

export function adminProjectPath(id: string): string {
  if (!uuidRe.test(id)) {
    return routes.admin.projects
  }
  return `/admin/projects/${encodeURIComponent(id)}`
}

export function adminTemplatePath(id: string): string {
  if (!uuidRe.test(id)) {
    return routes.admin.templates
  }
  return `/admin/templates/${encodeURIComponent(id)}`
}

export function adminMarketingBlogPostPath(id: string): string {
  if (!uuidRe.test(id)) {
    return routes.admin.marketingBlog
  }
  return `/admin/marketing/blog/${encodeURIComponent(id)}`
}

export function adminCareerPostingPath(id: string): string {
  if (!uuidRe.test(id)) {
    return routes.admin.careers
  }
  return `/admin/marketing/careers/${encodeURIComponent(id)}`
}

export function adminSubmissionPath(id: string): string {
  if (!uuidRe.test(id)) {
    return routes.admin.submissions
  }
  return `/admin/submissions/${encodeURIComponent(id)}`
}
