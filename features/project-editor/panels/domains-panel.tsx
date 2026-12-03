"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import {
  Globe,
  Plus,
  CheckCircle2,
  Clock,
  XCircle,
  RefreshCw,
  Trash2,
  Copy,
  Rocket,
  ExternalLink,
  ChevronDown,
  ChevronRight,
  Loader2,
  ShieldCheck,
  Radio,
} from "lucide-react"

import {
  useProjectDomains,
  useAddProjectDomain,
  useVerifyProjectDomain,
  useRemoveProjectDomain,
  useProvisionProjectDomain,
  useProjectDomainStatus,
} from "@/features/project-editor/lib/project-panel-hooks"
import { Button } from "@/shared/components/ui/button"
import { Input } from "@/shared/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog"
import type { ProjectDomainDTO } from "@/server/project/domains"

import {
  PanelShell,
  PanelEmpty,
  PanelErrorState,
  PanelLoadingRows,
} from "./_shared/panel-shell"

// ---------------------------------------------------------------------------
// Step tracker types
// ---------------------------------------------------------------------------

type StepState = "done" | "current" | "waiting" | "error"

function deriveSteps(domain: ProjectDomainDTO): {
  added: StepState
  dns: StepState
  verified: StepState
  provisioning: StepState
  live: StepState
} {
  const s = domain.status
  const ssl = domain.sslStatus

  if (s === "live") {
    return { added: "done", dns: "done", verified: "done", provisioning: "done", live: "done" }
  }

  if (s === "verified") {
    return { added: "done", dns: "done", verified: "done", provisioning: "current", live: "waiting" }
  }

  if (s === "failed" && (ssl === "failed" || ssl === "pending")) {
    return { added: "done", dns: "done", verified: "done", provisioning: "error", live: "waiting" }
  }

  if (s === "failed") {
    return { added: "done", dns: "done", verified: "error", provisioning: "waiting", live: "waiting" }
  }

  if (s === "verifying") {
    return { added: "done", dns: "done", verified: "current", provisioning: "waiting", live: "waiting" }
  }

  // pending
  return { added: "done", dns: "current", verified: "waiting", provisioning: "waiting", live: "waiting" }
}

// ---------------------------------------------------------------------------
// Step indicator icon
// ---------------------------------------------------------------------------

function StepIcon({ state, stepNum }: { state: StepState; stepNum: number }) {
  if (state === "done") {
    return (
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
        <CheckCircle2 className="h-3.5 w-3.5" />
      </div>
    )
  }
  if (state === "current") {
    return (
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-500/15 text-sky-500 ring-2 ring-sky-500/30">
        <span className="text-[10px] font-bold">{stepNum}</span>
      </div>
    )
  }
  if (state === "error") {
    return (
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-destructive/15 text-destructive">
        <XCircle className="h-3.5 w-3.5" />
      </div>
    )
  }
  // waiting
  return (
    <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-muted/60 text-muted-foreground/40">
      <span className="text-[10px] font-bold">{stepNum}</span>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Individual step row
// ---------------------------------------------------------------------------

function StepRow({
  stepNum,
  state,
  title,
  subtitle,
  children,
  isLast,
}: {
  stepNum: number
  state: StepState
  title: string
  subtitle?: string
  children?: React.ReactNode
  isLast?: boolean
}) {
  const hasContent = children && (state === "current" || state === "error")

  return (
    <div className="relative flex gap-3">
      {/* Vertical connector line */}
      {!isLast ? (
        <div className="absolute left-3 top-6 bottom-0 w-px bg-border/50" />
      ) : null}

      <StepIcon state={state} stepNum={stepNum} />

      <div className={`min-w-0 flex-1 ${isLast ? "" : "pb-4"}`}>
        <div className="flex items-center gap-2">
          <p className={`text-[12px] font-medium ${
            state === "done" ? "text-emerald-600 dark:text-emerald-400" :
            state === "current" ? "text-foreground" :
            state === "error" ? "text-destructive" :
            "text-muted-foreground/50"
          }`}>
            {title}
          </p>
          {state === "done" && subtitle ? (
            <span className="text-[10px] text-muted-foreground">{subtitle}</span>
          ) : null}
        </div>

        {hasContent ? (
          <div className="mt-2 space-y-2">
            {children}
          </div>
        ) : null}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// DomainRow — step tracker
// ---------------------------------------------------------------------------

function DomainRow({
  projectId,
  domain,
}: {
  projectId: string
  domain: ProjectDomainDTO
}) {
  const verify = useVerifyProjectDomain(projectId)
  const remove = useRemoveProjectDomain(projectId)
  const provision = useProvisionProjectDomain(projectId)
  const [expanded, setExpanded] = useState(true)
  /** Survives React Query refetch (deploy hints are not persisted on `project_domains`). */
  const [lastDeployHint, setLastDeployHint] = useState<string | null>(null)

  useEffect(() => {
    setLastDeployHint(null)
  }, [domain.id])

  const statusQuery = useProjectDomainStatus(projectId, domain.id, domain.status, domain.sslStatus)
  const liveData = statusQuery.data
  const effectiveDomain = liveData ?? domain
  const steps = deriveSteps(effectiveDomain)

  /** After TXT verify; show SSL row whenever ACM SSL is in progress (or we already have targets). */
  const showSslDnsSection =
    Boolean(effectiveDomain.sslValidationRecord) ||
    (effectiveDomain.sslStatus === "pending" &&
      (effectiveDomain.status === "verified" || effectiveDomain.status === "failed"))

  const isLive = effectiveDomain.status === "live"
  const deployHintBanner =
    (lastDeployHint ?? effectiveDomain.verifyHint)?.trim() ?? ""

  const handleVerify = async () => {
    try {
      const next = await verify.mutateAsync({ domainId: domain.id })
      if (next.status === "live") {
        toast.success("Domain is live!")
      } else if (next.status === "verified") {
        toast.success("DNS verified — setting up route & SSL…")
      } else if (next.status === "failed") {
        toast.error(
          next.verifyHint?.trim() ||
            "DNS verification failed. Check your records and try again.",
        )
      } else {
        toast.info("Still propagating — will retry automatically.")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Verification failed")
    }
  }

  const handleProvision = async () => {
    try {
      const next = await provision.mutateAsync({ domainId: domain.id })
      if (next.status === "live") {
        toast.success(`${domain.domain} is now live!`)
        if (next.verifyHint?.trim()) {
          setLastDeployHint(next.verifyHint.trim())
          toast.info(next.verifyHint, { duration: 12_000 })
        }
      } else if (next.sslValidationRecord) {
        toast.info("SSL certificate requested — add the CNAME record shown below, then wait for validation.")
      } else if (next.sslStatus === "pending") {
        toast.info("SSL certificate is being validated. This usually takes 5-30 minutes.")
      } else {
        toast.info("Provisioning in progress…")
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Provisioning failed — try again")
    }
  }

  const handleRemove = async () => {
    const ok = window.confirm(`Remove "${domain.domain}" from this project?`)
    if (!ok) return
    try {
      await remove.mutateAsync({ domainId: domain.id })
      toast.success("Domain removed")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove domain")
    }
  }

  const copy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success("Copied")
    } catch {
      toast.error("Copy failed")
    }
  }

  return (
    <li className="border-b border-border/40 last:border-b-0">
      {/* Header */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-muted/50"
      >
        <Globe className="h-4 w-4 shrink-0 text-muted-foreground/70" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[12.5px] font-medium text-foreground">
            {domain.domain}
          </p>
        </div>
        {isLive ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
            <Radio className="h-2.5 w-2.5" />
            Live
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-600 dark:text-amber-400">
            <Clock className="h-2.5 w-2.5" />
            Setting up
          </span>
        )}
        {expanded ? (
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
        )}
      </button>

      {/* Step tracker */}
      {expanded ? (
        <div className="bg-muted/20 px-3 pb-3 pt-1">
          <div className="pl-1">
            {/* Step 1: Domain Added */}
            <StepRow stepNum={1} state={steps.added} title="Domain added" subtitle={domain.domain} />

            {/* Step 2: Configure DNS */}
            <StepRow stepNum={2} state={steps.dns} title="Configure DNS">
              <p className="text-[10.5px] text-muted-foreground">
                Add these records at your DNS provider:
              </p>
              <div className="rounded-md border border-border/60 bg-background">
                {/* Routing record — CNAME for subdomains, A records for apex */}
                <div className="border-b border-border/40 px-2.5 py-2">
                  {domain.routingRecord.type === "A" ? (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">A Record</span>
                        <button
                          type="button"
                          onClick={() => {
                            const vals = domain.routingRecord.type === "A" ? domain.routingRecord.values.join(", ") : ""
                            void copy(vals)
                          }}
                          className="cursor-pointer text-muted-foreground hover:text-foreground"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                        Point <code className="text-[10px] text-foreground/80">{domain.domain}</code> to:
                      </p>
                      {domain.routingRecord.values.map((ip) => (
                        <code key={ip} className="mt-1 block text-[11px] font-medium text-foreground">{ip}</code>
                      ))}
                      <p className="mt-1 text-[10px] text-amber-600/80 dark:text-amber-400/80">
                        Root domains require A records (CNAME not allowed at apex).
                      </p>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">CNAME</span>
                        <button
                          type="button"
                          onClick={() => copy(domain.cnameTarget)}
                          className="cursor-pointer text-muted-foreground hover:text-foreground"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                      <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                        Point <code className="text-[10px] text-foreground/80">{domain.domain}</code> →
                      </p>
                      <code className="mt-1 block truncate text-[11px] font-medium text-foreground">{domain.cnameTarget}</code>
                    </>
                  )}
                </div>
                <div className="border-b border-border/40 px-2.5 py-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">TXT</span>
                    <button
                      type="button"
                      onClick={() => copy(domain.verificationRecord.value)}
                      className="cursor-pointer text-muted-foreground hover:text-foreground"
                    >
                      <Copy className="h-3 w-3" />
                    </button>
                  </div>
                  <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                    Create TXT at <code className="break-all text-[10px] text-foreground/80">{domain.verificationRecord.name}</code>
                  </p>
                  <code className="mt-1 block truncate text-[11px] font-medium text-foreground">{domain.verificationRecord.value}</code>
                </div>

                {/* ACM SSL validation CNAME — same targets repeated under Route & SSL while pending */}
                {showSslDnsSection ? (
                  <div className="border-t border-border/40 px-2.5 py-2">
                    {effectiveDomain.sslValidationRecord ? (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                            CNAME — SSL
                          </span>
                          <button
                            type="button"
                            onClick={() => copy(effectiveDomain.sslValidationRecord!.value)}
                            className="cursor-pointer text-muted-foreground hover:text-foreground"
                          >
                            <Copy className="h-3 w-3" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-[10.5px] text-muted-foreground">
                          Create CNAME at{" "}
                          <code className="break-all text-[10px] text-foreground/80">
                            {effectiveDomain.sslValidationRecord.name}
                          </code>
                        </p>
                        <code className="mt-1 block truncate text-[11px] font-medium text-foreground">
                          {effectiveDomain.sslValidationRecord.value}
                        </code>
                        <p className="mt-1 text-[10px] text-amber-600/80 dark:text-amber-400/80">
                          Required for SSL certificate — AWS validates domain ownership via this record.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">
                          CNAME — SSL
                        </p>
                        <p className="mt-1 text-[10.5px] leading-snug text-muted-foreground">
                          Validation name and value from AWS ACM will appear here as soon as they are returned (usually within a minute).
                          You can also check the <span className="font-medium text-foreground">Route &amp; SSL</span> step — use{" "}
                          <span className="font-medium text-foreground">Retry — Go Live</span> if it stays empty.
                        </p>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
              <p className="text-[10px] text-muted-foreground/70">
                DNS changes can take up to 48 hours to propagate, but usually take a few minutes.
              </p>
              <Button
                size="sm"
                onClick={handleVerify}
                disabled={verify.isPending}
                className="mt-1"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${verify.isPending ? "animate-spin" : ""}`} />
                {verify.isPending ? "Checking DNS…" : "I've added these — Verify"}
              </Button>
            </StepRow>

            {/* Step 3: DNS Verified */}
            <StepRow stepNum={3} state={steps.verified} title="DNS verified">
              {steps.verified === "error" ? (
                <>
                  <p className="text-[10.5px] text-destructive/80">
                    DNS verification failed. Make sure the TXT record at{" "}
                    <code className="text-[10px]">{domain.verificationRecord.name}</code>{" "}
                    has the exact value shown above, then try again.
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleVerify}
                    disabled={verify.isPending}
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${verify.isPending ? "animate-spin" : ""}`} />
                    {verify.isPending ? "Checking…" : "Retry verification"}
                  </Button>
                </>
              ) : null}
            </StepRow>

            {/* Step 4: Route & SSL */}
            <StepRow stepNum={4} state={steps.provisioning} title="Route & SSL">
              {steps.provisioning === "current" && effectiveDomain.sslStatus === "pending" ? (
                <div className="space-y-2">
                  {effectiveDomain.sslValidationRecord ? (
                    <div className="rounded-md border border-amber-400/45 bg-background px-2.5 py-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                        SSL — add this CNAME at your DNS provider
                      </p>
                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-muted-foreground">Name</span>
                        <button
                          type="button"
                          onClick={() => copy(effectiveDomain.sslValidationRecord!.name)}
                          className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                          aria-label="Copy SSL validation name"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                      <code className="mt-0.5 block break-all text-[11px] font-medium text-foreground">
                        {effectiveDomain.sslValidationRecord.name}
                      </code>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-muted-foreground">Value</span>
                        <button
                          type="button"
                          onClick={() => copy(effectiveDomain.sslValidationRecord!.value)}
                          className="shrink-0 cursor-pointer text-muted-foreground hover:text-foreground"
                          aria-label="Copy SSL validation value"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                      </div>
                      <code className="mt-0.5 block break-all text-[11px] font-medium text-foreground">
                        {effectiveDomain.sslValidationRecord.value}
                      </code>
                    </div>
                  ) : null}
                  <div className="flex items-start gap-2 rounded-md border border-amber-400/30 bg-amber-50/70 px-3 py-2 dark:border-amber-500/20 dark:bg-amber-950/30">
                    <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-amber-500" />
                    <div>
                      <p className="text-[11px] font-medium text-amber-900 dark:text-amber-100">
                        Waiting for SSL certificate validation…
                      </p>
                      <p className="text-[10px] text-amber-900/70 dark:text-amber-100/70">
                        {effectiveDomain.sslValidationRecord
                          ? "After you add the CNAME above (and in Configure DNS), AWS validates automatically — usually 5–30 minutes."
                          : "Waiting for AWS ACM to return the SSL validation CNAME. It will appear in the box above and under Configure DNS when ready — or use Retry — Go Live if this stays empty."}
                      </p>
                    </div>
                  </div>
                </div>
              ) : steps.provisioning === "current" ? (
                <div className="flex items-center gap-2 rounded-md border border-sky-400/30 bg-sky-50/70 px-3 py-2 dark:border-sky-500/20 dark:bg-sky-950/30">
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-sky-500" />
                  <div>
                    <p className="text-[11px] font-medium text-sky-900 dark:text-sky-100">
                      Registering route &amp; provisioning SSL…
                    </p>
                    <p className="text-[10px] text-sky-900/70 dark:text-sky-100/70">
                      This usually takes a few seconds. The page will update automatically.
                    </p>
                  </div>
                </div>
              ) : null}
              {steps.provisioning === "error" ? (
                <>
                  <p className="text-[10.5px] text-destructive/80">
                    {effectiveDomain.sslStatus === "failed"
                      ? "SSL certificate provisioning failed. Make sure the SSL CNAME record is added correctly."
                      : "Route registration or SSL provisioning failed. This can happen if the runtime server is temporarily unavailable."}
                  </p>
                  <Button
                    size="sm"
                    onClick={handleProvision}
                    disabled={provision.isPending}
                  >
                    <Rocket className={`h-3.5 w-3.5 ${provision.isPending ? "animate-bounce" : ""}`} />
                    {provision.isPending ? "Retrying…" : "Retry — Go Live"}
                  </Button>
                </>
              ) : null}
            </StepRow>

            {/* Step 5: Live */}
            <StepRow stepNum={5} state={steps.live} title="Live" isLast>
              {steps.live === "done" ? null : null}
            </StepRow>
          </div>

          {/* Live success banner */}
          {isLive ? (
            <div className="mt-2 flex items-start gap-2 rounded-lg border border-emerald-400/40 bg-emerald-50/70 p-3 dark:border-emerald-500/30 dark:bg-emerald-950/30">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
              <div className="min-w-0 flex-1">
                <p className="text-[12px] font-semibold text-emerald-900 dark:text-emerald-100">
                  Your site is live
                </p>
                <p className="mt-0.5 text-[10.5px] text-emerald-900/80 dark:text-emerald-100/80">
                  SSL active · Serving at{" "}
                  <a
                    href={`https://${domain.domain}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium underline"
                  >
                    https://{domain.domain}
                  </a>
                </p>
                <p className="mt-1.5 text-[10px] leading-snug text-emerald-900/65 dark:text-emerald-100/65">
                  SSL and routing are configured on our side. A <span className="font-medium">503</span>{" "}
                  usually means the site container is not healthy yet — use{" "}
                  <span className="font-medium">Re-sync</span> after Publish, or wait for health checks.
                </p>
                {deployHintBanner ? (
                  <p className="mt-1.5 rounded-md border border-amber-400/35 bg-amber-50/80 px-2 py-1.5 text-[10px] text-amber-950 dark:border-amber-500/25 dark:bg-amber-950/40 dark:text-amber-100">
                    {deployHintBanner}
                  </p>
                ) : null}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1.5">
                <a
                  href={`https://${domain.domain}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-7 items-center gap-1 rounded-md bg-emerald-600/90 px-2.5 text-[10px] font-semibold text-white shadow-sm transition-colors hover:bg-emerald-600"
                >
                  Open
                  <ExternalLink className="h-3 w-3" />
                </a>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2 text-[10px]"
                  onClick={handleProvision}
                  disabled={provision.isPending}
                >
                  {provision.isPending ? "Syncing…" : "Re-sync"}
                </Button>
              </div>
            </div>
          ) : null}

          {/* Remove button */}
          <div className="mt-3 flex justify-end">
            <Button
              size="sm"
              variant="ghost"
              onClick={handleRemove}
              disabled={remove.isPending}
              className="text-[11px] text-destructive/70 hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="h-3 w-3" />
              Remove domain
            </Button>
          </div>
        </div>
      ) : null}
    </li>
  )
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

export default function DomainsPanel({ projectId }: { projectId: string }) {
  const { data, isPending, error } = useProjectDomains(projectId)
  const addDomain = useAddProjectDomain(projectId)
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState("")

  const handleAdd = async () => {
    try {
      await addDomain.mutateAsync({ domain: value })
      toast.success("Domain added — configure your DNS records next.")
      setValue("")
      setOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to add domain")
    }
  }

  const action = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted/60"
    >
      <Plus className="h-3 w-3" />
      Add
    </button>
  )

  return (
    <PanelShell icon={Globe} title="Domains" action={action}>
      {isPending ? (
        <PanelLoadingRows rows={3} />
      ) : error ? (
        <PanelErrorState message={error.message ?? "Failed to load domains"} />
      ) : !data || data.length === 0 ? (
        <PanelEmpty
          title="No custom domain yet"
          description="Connect your own domain to make your project accessible at a custom URL with SSL."
        >
          <Button size="sm" onClick={() => setOpen(true)}>
            <Globe className="h-3.5 w-3.5" />
            Add a domain
          </Button>
        </PanelEmpty>
      ) : (
        <ul>
          {data.map((d) => (
            <DomainRow key={d.id} projectId={projectId} domain={d} />
          ))}
        </ul>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Add a custom domain</DialogTitle>
            <DialogDescription>
              Enter the domain you want to connect. You&apos;ll get DNS records
              to configure at your provider.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <label className="grid gap-1.5 text-[12px]">
              <span className="font-medium text-muted-foreground">Domain</span>
              <Input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="app.example.com"
                autoFocus
              />
            </label>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={addDomain.isPending}
            >
              Cancel
            </Button>
            <Button onClick={handleAdd} disabled={addDomain.isPending || !value.trim()}>
              {addDomain.isPending ? "Adding…" : "Add domain"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PanelShell>
  )
}
