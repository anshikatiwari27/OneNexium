import {
  AdminDescriptionList,
  AdminPage,
  AdminPageHeader,
  AdminPanel,
  adminCodeInlineClass,
} from "@/features/admin/ui"
import { getAdminSystemSnapshot } from "@/server/admin/system-health"
import { AdminAiModelSettings } from "./admin-ai-model-settings"
import { cn } from "@/shared/lib/utils"

function BoolPill({ ok }: { ok: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        ok
          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
          : "bg-destructive/15 text-destructive",
      )}
    >
      {ok ? "OK" : "Unreachable"}
    </span>
  )
}

export async function AdminSystemView() {
  const snap = await getAdminSystemSnapshot()

  return (
    <AdminPage size="wide">
      <AdminPageHeader
        eyebrow="Platform"
        title="System"
        description="Read-only deployment context for operators. No secrets are shown on this page."
      />

      <AdminPanel title="Environment">
        <AdminDescriptionList
          items={[
            {
              label: "App version",
              value: <span className={adminCodeInlineClass}>{snap.appVersion}</span>,
            },
            {
              label: "Node env",
              value: <span className={adminCodeInlineClass}>{snap.nodeEnv}</span>,
            },
            {
              label: "Database",
              value: <BoolPill ok={snap.databaseReachable} />,
            },
            {
              label: "NEXT_PUBLIC_SITE_URL",
              value: snap.publicSiteUrl ? (
                <span className={adminCodeInlineClass}>{snap.publicSiteUrl}</span>
              ) : (
                <span className="text-muted-foreground">Not set</span>
              ),
            },
            {
              label: "NEXT_PUBLIC_APPS_DOMAIN",
              value: snap.publicAppsDomain ? (
                <span className={adminCodeInlineClass}>{snap.publicAppsDomain}</span>
              ) : (
                <span className="text-muted-foreground">Not set</span>
              ),
            },
            {
              label: "APPS_DOMAIN (server)",
              value: snap.serverAppsDomain ? (
                <span className={adminCodeInlineClass}>{snap.serverAppsDomain}</span>
              ) : (
                <span className="text-muted-foreground">Not set</span>
              ),
            },
            {
              label: "AWS_REGION",
              value: snap.awsRegion ? (
                <span className={adminCodeInlineClass}>{snap.awsRegion}</span>
              ) : (
                <span className="text-muted-foreground">Not set</span>
              ),
            },
          ]}
        />
      </AdminPanel>
      <AdminPanel title="AI Models">
        <AdminAiModelSettings />
      </AdminPanel>
    </AdminPage>
  )
}
