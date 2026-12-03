import Link from "next/link"

import { adminProjectPath } from "@/config/admin-paths"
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
import { routes } from "@/config/routes"
import type { AdminUserDetail } from "@/server/admin/users"
type Props = {
  user: AdminUserDetail
}

function dash(v: string | null | undefined) {
  if (v == null || String(v).trim() === "") return "—"
  return v
}

/**
 * Read-only user profile and related workspaces / projects (super admin).
 */
export function AdminUserDetailView({ user }: Props) {
  return (
    <AdminPage size="wide">
      <AdminPageHeader
        eyebrow="User"
        title={user.name?.trim() || user.email}
        description={`User id · ${user.id}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href={routes.admin.users}
              className={adminButtonSecondaryClass}
            >
              ← All users
            </Link>
            <Link
              href={routes.platform.dashboard}
              className={adminButtonSecondaryClass}
            >
              Open app
            </Link>
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <AdminPanel title="Account">
          <div className="mb-4 flex items-start gap-4">
            {user.image ? (
              <img
                src={user.image}
                alt=""
                className="h-16 w-16 rounded-2xl object-cover ring-1 ring-border"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div
                className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 font-heading text-lg font-bold text-primary"
                aria-hidden
              >
                {(user.email[0] ?? "?").toUpperCase()}
              </div>
            )}
            <p className="text-sm text-muted-foreground">
              Member since {user.createdAt.toLocaleString()}
            </p>
          </div>
          <AdminDescriptionList
            items={[
              { label: "Email", value: user.email },
              { label: "Display name", value: dash(user.name) },
              {
                label: "Email verified",
                value: user.emailVerifiedAt
                  ? user.emailVerifiedAt.toLocaleString()
                  : "Not verified",
              },
              {
                label: "Onboarding",
                value: user.hasCompletedOnboarding ? "Complete" : "Pending",
              },
              { label: "Onboarding role", value: dash(user.onboardingRole) },
              { label: "Onboarding goal", value: dash(user.onboardingGoal) },
              {
                label: "Sign-in",
                value: user.hasPassword
                  ? "Email & password (hash stored)"
                  : "OAuth or invite-only",
              },
              {
                label: "Platform admin",
                value: user.isPlatformAdmin ? "Yes" : "No",
              },
            ]}
          />
        </AdminPanel>

        <div className="flex flex-col gap-6">
          <AdminPanel
            title="Workspaces"
            toolbar={
              <span className="text-xs text-muted-foreground">
                {user.workspaces.length} total
              </span>
            }
            padded
          >
            {user.workspaces.length === 0 ? (
              <p className="text-sm text-muted-foreground">No workspaces.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {user.workspaces.map((w) => (
                  <li
                    key={w.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-muted/20 px-3 py-2"
                  >
                    <span className="font-medium text-foreground">
                      {w.name}
                    </span>
                    <code className="shrink-0 text-[11px] text-muted-foreground">
                      {w.id.slice(0, 8)}…
                    </code>
                  </li>
                ))}
              </ul>
            )}
          </AdminPanel>

          <AdminPanel
            title="Projects"
            toolbar={
              <span className="text-xs text-muted-foreground">
                {user.projectCount.toLocaleString()}{" "}
                {user.projectCount === 1 ? "project" : "projects"}{" "}
                (showing {user.projects.length})
              </span>
            }
            padded={false}
          >
            <div className="p-4 sm:p-5">
              {user.projects.length === 0 ? (
                <p className="text-sm text-muted-foreground">No projects yet.</p>
              ) : (
                <AdminTableWrap>
                  <table className="min-w-full text-left text-sm">
                    <thead className={adminTheadClass}>
                      <tr>
                        <th className={adminThClass}>Name</th>
                        <th className={adminThClass}>Status</th>
                        <th className={adminThClass}>Subdomain</th>
                        <th className={`${adminThClass} whitespace-nowrap`}>
                          Created
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {user.projects.map((p) => (
                        <tr key={p.id} className={adminTrClass}>
                          <td className="px-4 py-3">
                            <Link
                              href={adminProjectPath(p.id)}
                              className={adminLinkAccentClass}
                            >
                              {p.name}
                            </Link>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {p.status}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">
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
            </div>
            <p className="border-t border-border/50 px-4 py-3 text-xs text-muted-foreground sm:px-5">
              Find more with{" "}
              <Link
                href={`${routes.admin.projects}?q=${encodeURIComponent(user.id)}`}
                className={adminLinkAccentClass}
              >
                project search
              </Link>{" "}
              (owner / id match).
            </p>
          </AdminPanel>
        </div>
      </div>
    </AdminPage>
  )
}
