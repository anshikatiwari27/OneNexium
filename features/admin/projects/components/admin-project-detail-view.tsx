import Link from "next/link"

import { adminProjectPath, adminUserPath } from "@/config/admin-paths"
import {
  AdminDescriptionList,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminTableWrap,
  adminButtonSecondaryClass,
  adminLinkAccentClass,
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui"
import { AdminPagination } from "@/features/admin/components/admin-pagination"
import { routes } from "@/config/routes"
import { productionUrlToAbsoluteHref } from "@/shared/lib/production-url"
import { cn } from "@/shared/lib/utils"
import type { AdminBuildJobRow } from "@/server/admin/build-jobs"
import type { AdminProjectDetail } from "@/server/admin/projects"
import type { PaginatedResult } from "@/server/admin/types"

type Props = {
  project: AdminProjectDetail
  builds: PaginatedResult<AdminBuildJobRow>
}

function dash(v: string | null | undefined) {
  if (v == null || String(v).trim() === "") return "—"
  return v
}

/**
 * Project metadata, prompt, owner, and recent build jobs (super admin).
 */
export function AdminProjectDetailView({ project, builds }: Props) {
  const detailBase = adminProjectPath(project.id)

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        eyebrow="Project"
        title={project.name}
        description={`Project id · ${project.id}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href={routes.admin.projects}
              className={adminButtonSecondaryClass}
            >
              ← All projects
            </Link>
            <Link
              href={`/project/${project.id}`}
              className={adminButtonSecondaryClass}
            >
              Open in editor
            </Link>
            <Link
              href={`${routes.admin.buildJobs}?q=${encodeURIComponent(project.id)}`}
              className={adminButtonSecondaryClass}
            >
              All builds (search)
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <AdminPanel title="Ownership & routing">
          <AdminDescriptionList
            items={[
              {
                label: "Owner",
                value: (
                  <Link
                    href={adminUserPath(project.userId)}
                    className={adminLinkAccentClass}
                  >
                    {project.ownerName?.trim() || project.ownerEmail}
                  </Link>
                ),
              },
              { label: "Owner email", value: project.ownerEmail },
              {
                label: "Workspace",
                value:
                  project.workspaceName && project.workspaceId
                    ? `${project.workspaceName} (${project.workspaceId.slice(0, 8)}…)`
                    : dash(project.workspaceName),
              },
              {
                label: "Template",
                value:
                  project.templateTitle && project.templateId
                    ? `${project.templateTitle}`
                    : dash(project.templateTitle),
              },
              { label: "Tenant id", value: dash(project.tenantId) },
              { label: "Subdomain", value: dash(project.subdomain) },
              {
                label: "Production URL",
                value: (() => {
                  const raw = project.productionUrl?.trim() ?? ""
                  if (raw === "") return "—"
                  const href = productionUrlToAbsoluteHref(project.productionUrl)
                  if (href) {
                    return (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className={cn(
                          adminLinkAccentClass,
                          "underline",
                          "break-all",
                        )}
                        title={href !== raw ? `Opens: ${href}` : undefined}
                      >
                        {raw}
                      </a>
                    )
                  }
                  return (
                    <span
                      className="break-all text-muted-foreground"
                      title="Value could not be parsed as an http(s) URL"
                    >
                      {raw}
                    </span>
                  )
                })(),
              },
              { label: "Status", value: project.status },
              { label: "Visibility", value: project.visibility },
              {
                label: "Last edited",
                value: project.lastEditedAt.toLocaleString(),
              },
              { label: "Created", value: project.createdAt.toLocaleString() },
            ]}
          />
        </AdminPanel>

        <AdminPanel title="Description">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
            {project.description || "—"}
          </p>
        </AdminPanel>
      </div>

      <AdminPanel title="Builder prompt" padded>
        <div className="max-h-72 overflow-auto rounded-xl border border-border/50 bg-muted/30 p-4 font-mono text-xs leading-relaxed text-foreground">
          {project.prompt || "—"}
        </div>
      </AdminPanel>

      <AdminPanel
        title="Build jobs (this project)"
        toolbar={
          <span className="text-xs text-muted-foreground">
            {builds.total.toLocaleString()}{" "}
            {builds.total === 1 ? "job" : "jobs"} total
          </span>
        }
        padded={false}
      >
        <div className="p-4 sm:p-5">
          {builds.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No build jobs yet.</p>
          ) : (
            <AdminTableWrap>
              <table className="min-w-full text-left text-sm">
                <thead className={adminTheadClass}>
                  <tr>
                    <th className={adminThClass}>Status</th>
                    <th className={adminThClass}>Attempt</th>
                    <th className={adminThClass}>Image</th>
                    <th className={`${adminThClass} whitespace-nowrap`}>
                      Started
                    </th>
                    <th className={`${adminThClass} whitespace-nowrap`}>
                      Finished
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {builds.items.map((j) => (
                    <tr key={j.id} className={adminTrClass}>
                      <td className="px-4 py-3 text-sm text-foreground">
                        {j.status}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {j.attempt}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {j.imageTag ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {j.startedAt.toLocaleString()}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {j.finishedAt
                          ? j.finishedAt.toLocaleString()
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminTableWrap>
          )}
          <div className="mt-4">
            <AdminPagination
              basePath={detailBase}
              page={builds.page}
              pageCount={builds.pageCount}
            />
          </div>
        </div>
      </AdminPanel>
    </AdminPage>
  )
}
