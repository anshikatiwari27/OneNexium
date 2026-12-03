"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Users, Save, ShieldCheck } from "lucide-react"

import {
  useProjectAuthSettings,
  useUpdateProjectAuthSettings,
} from "@/features/project-editor/lib/project-panel-hooks"
import { Button } from "@/shared/components/ui/button"
import { Input } from "@/shared/components/ui/input"
import type { AuthProviderFlags } from "@/server/project/auth-settings"

import {
  PanelShell,
  PanelErrorState,
  PanelLoadingRows,
} from "./_shared/panel-shell"

const PROVIDER_ROWS: Array<{ key: keyof AuthProviderFlags; label: string; hint: string }> = [
  { key: "email", label: "Email + password", hint: "Classic signup with verification." },
  { key: "magicLink", label: "Magic link", hint: "Passwordless email sign-in." },
  { key: "google", label: "Google", hint: "OAuth via Google." },
  { key: "github", label: "GitHub", hint: "OAuth via GitHub." },
]

export default function UsersAuthPanel({ projectId }: { projectId: string }) {
  const { data, isPending, error } = useProjectAuthSettings(projectId)
  const update = useUpdateProjectAuthSettings(projectId)

  const [enabled, setEnabled] = useState(false)
  const [providers, setProviders] = useState<AuthProviderFlags>({})
  const [emailFromDomain, setEmailFromDomain] = useState("")
  const [allowSignup, setAllowSignup] = useState(true)

  // Sync the fetched server payload -> local form state without useEffect.
  // Pattern from the React docs ("Storing information from previous renders"):
  // when the upstream stamp changes, set it and initialise the form inline.
  const [lastSync, setLastSync] = useState<string | null>(null)
  if (data) {
    const stamp = `${data.projectId}:${data.updatedAt}`
    if (lastSync !== stamp) {
      setLastSync(stamp)
      setEnabled(data.enabled)
      setProviders(data.providers)
      setEmailFromDomain(data.emailFromDomain ?? "")
      setAllowSignup(data.allowSignup)
    }
  }

  const toggleProvider = (k: keyof AuthProviderFlags) =>
    setProviders((p) => ({ ...p, [k]: !p[k] }))

  const handleSave = async () => {
    try {
      await update.mutateAsync({
        enabled,
        providers,
        allowSignup,
        emailFromDomain: emailFromDomain.trim() || null,
      })
      toast.success("Auth settings saved")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save")
    }
  }

  return (
    <PanelShell
      icon={Users}
      title="Users & Auth"
      footer="Configures how end-users log in to the generated app."
    >
      {isPending ? (
        <PanelLoadingRows rows={4} />
      ) : error ? (
        <PanelErrorState message={error.message ?? "Failed to load auth settings"} />
      ) : (
        <div className="space-y-4 p-4">
          <label className="flex items-center justify-between rounded-md border border-border/60 bg-muted/30 px-3 py-2.5">
            <div>
              <p className="text-[12.5px] font-medium text-foreground">Enable authentication</p>
              <p className="text-[10.5px] text-muted-foreground">
                Adds sign-in, session, and user table to the app.
              </p>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4 w-4 cursor-pointer accent-primary"
            />
          </label>

          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Providers
            </p>
            <div className="divide-y divide-border/50 overflow-hidden rounded-md border border-border/60">
              {PROVIDER_ROWS.map((p) => (
                <label
                  key={p.key}
                  className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2.5 transition-colors hover:bg-muted/40"
                >
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-medium text-foreground">{p.label}</p>
                    <p className="text-[10.5px] text-muted-foreground">{p.hint}</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(providers[p.key])}
                    onChange={() => toggleProvider(p.key)}
                    disabled={!enabled}
                    className="h-4 w-4 cursor-pointer accent-primary disabled:cursor-not-allowed"
                  />
                </label>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between rounded-md border border-border/60 bg-muted/30 px-3 py-2.5">
            <div>
              <p className="text-[12.5px] font-medium text-foreground">Allow new signups</p>
              <p className="text-[10.5px] text-muted-foreground">
                Turn off to make the app invite-only.
              </p>
            </div>
            <input
              type="checkbox"
              checked={allowSignup}
              onChange={(e) => setAllowSignup(e.target.checked)}
              disabled={!enabled}
              className="h-4 w-4 cursor-pointer accent-primary disabled:cursor-not-allowed"
            />
          </label>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Email sending domain
            </label>
            <Input
              value={emailFromDomain}
              onChange={(e) => setEmailFromDomain(e.target.value)}
              placeholder="mail.example.com"
              disabled={!enabled}
            />
            <p className="mt-1.5 text-[10.5px] text-muted-foreground">
              Used as the From: address for magic links and verification emails.
            </p>
          </div>

          <Button
            size="sm"
            className="w-full"
            onClick={handleSave}
            disabled={update.isPending}
          >
            <Save className="h-3.5 w-3.5" />
            {update.isPending ? "Saving…" : "Save"}
          </Button>

          <div className="flex items-start gap-2 rounded-md border border-dashed border-border/60 p-3 text-[10.5px] leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
            <span>
              Provider credentials (OAuth client secret, SMTP password) are stored encrypted via
              project secrets.
            </span>
          </div>
        </div>
      )}
    </PanelShell>
  )
}
