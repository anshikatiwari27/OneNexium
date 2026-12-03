"use client"

import { useState } from "react"
import { toast } from "sonner"
import { ShoppingCart, Save } from "lucide-react"

import {
  useProjectCommerce,
  useUpdateProjectCommerce,
  useProjectSecrets,
  useUpsertProjectSecret,
} from "@/features/project-editor/lib/project-panel-hooks"
import { Button } from "@/shared/components/ui/button"
import { Input } from "@/shared/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select"

import {
  PanelShell,
  PanelErrorState,
  PanelLoadingRows,
} from "./_shared/panel-shell"

const CURRENCIES = ["USD", "EUR", "GBP", "INR", "CAD", "AUD", "JPY"] as const

export default function CommercePanel({ projectId }: { projectId: string }) {
  const { data, isPending, error } = useProjectCommerce(projectId)
  const update = useUpdateProjectCommerce(projectId)
  const secretsQuery = useProjectSecrets(projectId)
  const upsertSecret = useUpsertProjectSecret(projectId)

  const [enabled, setEnabled] = useState(false)
  const [currency, setCurrency] = useState("USD")
  const [pubKey, setPubKey] = useState("")
  const [secretKey, setSecretKey] = useState("")

  const [lastSync, setLastSync] = useState<string | null>(null)
  if (data) {
    const stamp = `${data.projectId}:${data.updatedAt}`
    if (lastSync !== stamp) {
      setLastSync(stamp)
      setEnabled(data.enabled)
      setCurrency(data.currency)
      setPubKey("")
      setSecretKey("")
    }
  }

  const handleSave = async () => {
    try {
      const patch: {
        enabled?: boolean
        currency?: string
        stripePublishableKeyRef?: string | null
        stripeSecretKeyRef?: string | null
      } = { enabled, currency }

      if (pubKey.trim()) {
        await upsertSecret.mutateAsync({
          key: "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
          value: pubKey.trim(),
          scope: "client",
        })
        patch.stripePublishableKeyRef = "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"
      }
      if (secretKey.trim()) {
        await upsertSecret.mutateAsync({
          key: "STRIPE_SECRET_KEY",
          value: secretKey.trim(),
          scope: "server",
        })
        patch.stripeSecretKeyRef = "STRIPE_SECRET_KEY"
      }

      await update.mutateAsync(patch)
      toast.success("Commerce settings saved")
      setPubKey("")
      setSecretKey("")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save")
    }
  }

  const hasStripePub = secretsQuery.data?.some(
    (s) => s.key === "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY",
  ) || Boolean(data?.stripePublishableKeyRef)
  const hasStripeSecret = secretsQuery.data?.some(
    (s) => s.key === "STRIPE_SECRET_KEY",
  ) || Boolean(data?.stripeSecretKeyRef)

  return (
    <PanelShell icon={ShoppingCart} title="Commerce">
      {isPending ? (
        <PanelLoadingRows rows={4} />
      ) : error ? (
        <PanelErrorState message={error.message ?? "Failed to load commerce settings"} />
      ) : (
        <div className="space-y-4 p-4">
          <label className="flex items-center justify-between rounded-md border border-border/60 bg-muted/30 px-3 py-2.5">
            <div>
              <p className="text-[12.5px] font-medium text-foreground">Enable commerce</p>
              <p className="text-[10.5px] text-muted-foreground">
                Wires Stripe into the generated app.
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
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Currency
            </label>
            <Select value={currency} onValueChange={setCurrency}>
              <SelectTrigger className="h-9 text-[12px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CURRENCIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Stripe publishable key
              {hasStripePub ? (
                <span className="ml-2 text-[10px] font-normal text-emerald-500">stored</span>
              ) : null}
            </label>
            <Input
              type="text"
              value={pubKey}
              onChange={(e) => setPubKey(e.target.value)}
              placeholder={hasStripePub ? "•••••••• (change to rotate)" : "pk_live_..."}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Stripe secret key
              {hasStripeSecret ? (
                <span className="ml-2 text-[10px] font-normal text-emerald-500">stored</span>
              ) : null}
            </label>
            <Input
              type="password"
              value={secretKey}
              onChange={(e) => setSecretKey(e.target.value)}
              placeholder={hasStripeSecret ? "•••••••• (change to rotate)" : "sk_live_..."}
            />
            <p className="mt-1.5 text-[10.5px] text-muted-foreground">
              Stored in AWS Secrets Manager. Never sent to the browser or AI.
            </p>
          </div>

          <Button
            size="sm"
            className="w-full"
            onClick={handleSave}
            disabled={update.isPending || upsertSecret.isPending}
          >
            <Save className="h-3.5 w-3.5" />
            {update.isPending || upsertSecret.isPending ? "Saving…" : "Save"}
          </Button>
        </div>
      )}
    </PanelShell>
  )
}
