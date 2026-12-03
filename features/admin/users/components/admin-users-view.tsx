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
import { adminUserPath } from "@/config/admin-paths"
import { routes } from "@/config/routes"
import { listUsersForAdmin } from "@/server/admin/users"
import {
  adminUsersPageSize,
  adminUsersPageSizeParam,
  type AdminUsersViewMode,
} from "@/server/admin/users-view-params"
import { cn } from "@/shared/lib/utils"

import { AdminUserGridCard } from "./admin-user-grid-card"
import { AdminUsersViewToggle } from "./admin-users-view-toggle"

type AdminUsersViewProps = {
  q?: string | null
  page?: string | null
  view: AdminUsersViewMode
}

export async function AdminUsersView({ q, page, view }: AdminUsersViewProps) {
  const pageSize = adminUsersPageSize(view)
  const data = await listUsersForAdmin({
    q: q ?? null,
    page: page ?? null,
    pageSize: adminUsersPageSizeParam(view),
  })

  const viewLabel = view === "grid" ? "Grid" : "List"

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        title="Users"
        description={`${data.total.toLocaleString()} total · ${viewLabel} shows ${pageSize} per page. Search by name, email, or user id.`}
        action={<AdminUsersViewToggle active={view} q={q} />}
      />

      <form
        method="get"
        action={routes.admin.users}
        className={cn(adminFormRowClass)}
      >
        {view === "list" ? <input type="hidden" name="view" value="list" /> : null}
        <div className="min-w-[200px] flex-1">
          <label htmlFor="admin-users-q" className={adminFormLabelClass}>
            Search
          </label>
          <input
            id="admin-users-q"
            name="q"
            type="search"
            defaultValue={q ?? ""}
            placeholder="Email, name, or UUID"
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
            <p className="text-sm text-muted-foreground">No users match.</p>
          ) : view === "grid" ? (
            <div
              className={cn(
                "grid gap-4 sm:gap-5",
                "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
              )}
            >
              {data.items.map((u) => (
                <AdminUserGridCard key={u.id} user={u} />
              ))}
            </div>
          ) : (
            <AdminTableWrap>
              <table className="min-w-full text-left text-sm">
                <thead className={adminTheadClass}>
                  <tr>
                    <th className={adminThClass}>Email</th>
                    <th className={adminThClass}>Name</th>
                    <th className={adminThClass}>Onboarding</th>
                    <th className={`${adminThClass} whitespace-nowrap`}>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((u) => (
                    <tr key={u.id} className={adminTrClass}>
                      <td className="px-4 py-3 text-sm text-foreground">
                        <Link href={adminUserPath(u.id)} className={adminLinkAccentClass}>
                          {u.email}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {u.name ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {u.hasCompletedOnboarding ? "Done" : "Pending"}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                        {u.createdAt.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </AdminTableWrap>
          )}
          <div className="mt-4">
            <AdminPagination
              basePath={routes.admin.users}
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
