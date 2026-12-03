import Link from "next/link"

import {
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  AdminTableWrap,
  adminButtonSecondaryClass,
  adminFormLabelClass,
  adminFormRowClass,
  adminInputClass,
  adminLinkAccentClass,
  adminTheadClass,
  adminThClass,
  adminTrClass,
} from "@/features/admin/ui"
import { AdminPagination } from "@/features/admin/components/admin-pagination"
import { adminProjectPath } from "@/config/admin-paths"
import { routes } from "@/config/routes"
import { listProjectsForAdmin } from "@/server/admin/projects"
import {
  adminProjectsPageSize,
  adminProjectsPageSizeParam,
  type AdminProjectsViewMode,
} from "@/server/admin/projects-view-params"
import { cn } from "@/shared/lib/utils"

import { AdminProjectGridCard } from "./admin-project-grid-card"
import { AdminProjectsViewToggle } from "./admin-projects-view-toggle"

type AdminProjectsViewProps = {
  q?: string | null
  page?: string | null
  view: AdminProjectsViewMode
}

export async function AdminProjectsView({ q, page, view }: AdminProjectsViewProps) {
  const pageSize = adminProjectsPageSize(view)
  const data = await listProjectsForAdmin({
    q: q ?? null,
    page: page ?? null,
    pageSize: adminProjectsPageSizeParam(view),
  })

  const viewLabel = view === "grid" ? "Grid" : "List"

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="Projects"
        description={`${data.total.toLocaleString()} total · ${viewLabel} shows ${pageSize} per page. Search by name, subdomain, tenant, URL, project id, or user id.`}
        action={<AdminProjectsViewToggle active={view} q={q} />}
      />

      <form
        method="get"
        action={routes.admin.projects}
        className={cn(adminFormRowClass)}
      >
        {view === "list" ? <input type="hidden" name="view" value="list" /> : null}
        <div className="min-w-[200px] flex-1">
          <label htmlFor="admin-projects-q" className={adminFormLabelClass}>
            Search
          </label>
          <input
            id="admin-projects-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder="Name, subdomain, id…"
            className={adminInputClass}
            autoComplete="off"
          />
        </div>
        <button type="submit" className={adminButtonSecondaryClass}>
          Search
        </button>
      </form>

      <AdminPanel padded={false}>
        <div className="p-4 sm:p-5">
          {data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">No projects match.</p>
          ) : view === "grid" ? (
            <div
              className={cn(
                "grid gap-4 sm:gap-5",
                "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
              )}
            >
              {data.items.map((p) => (
                <AdminProjectGridCard key={p.id} project={p} />
              ))}
            </div>
          ) : (
            <AdminTableWrap>
              <table className="min-w-full text-left text-sm">
                <thead className={adminTheadClass}>
                  <tr>
                    <th className={adminThClass}>Name</th>
                    <th className={adminThClass}>Owner</th>
                    <th className={adminThClass}>Status</th>
                    <th className={adminThClass}>Subdomain</th>
                    <th className={`${adminThClass} whitespace-nowrap`}>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => (
                    <tr key={p.id} className={adminTrClass}>
                      <td className="px-4 py-3 text-sm text-foreground">
                        <Link href={adminProjectPath(p.id)} className={adminLinkAccentClass}>
                          {p.name}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {p.ownerEmail}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {p.status}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {p.subdomain ?? "—"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {p.createdAt.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminTableWrap>
          )}
          <div className="mt-4">
            <AdminPagination
              basePath={routes.admin.projects}
              page={data.page}
              pageCount={data.pageCount}
              q={q ?? null}
              {...(view === "list" ? { extra: { view: "list" } } : {})}
            />
          </div>
        </div>
      </AdminPanel>
    </AdminPage>
  )
}
