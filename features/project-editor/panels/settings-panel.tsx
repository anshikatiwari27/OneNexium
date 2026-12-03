"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { Settings, Save, Palette, History, Archive, RefreshCw, Download } from "lucide-react"

import {
  useProjectSettings,
  useUpdateProjectSettings,
  useProjectBranding,
  useUpdateProjectBranding,
  useProjectVersions,
  useArchiveProject,
  useDownloadProject,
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
import type { AppVisibility } from "@/server/project/settings"

import {
  PanelShell,
  PanelErrorState,
  PanelLoadingRows,
  PanelSectionHeader,
} from "./_shared/panel-shell"

type TabId = "general" | "branding" | "versions"

export default function SettingsPanel({ projectId }: { projectId: string }) {
  const [tab, setTab] = useState<TabId>("general")
  return (
    <PanelShell icon={Settings} title="Settings">
      <div className="sticky top-0 z-[1] flex gap-1 border-b border-border/60 bg-card/95 px-3 py-2 backdrop-blur">
        {([
          { id: "general", label: "General" },
          { id: "branding", label: "Branding" },
          { id: "versions", label: "Versions" },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`cursor-pointer rounded-md px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ${
              tab === t.id
                ? "bg-muted text-foreground"
                : "text-muted-foreground hover:bg-muted/50"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "general" ? <GeneralTab projectId={projectId} /> : null}
      {tab === "branding" ? <BrandingTab projectId={projectId} /> : null}
      {tab === "versions" ? <VersionsTab projectId={projectId} /> : null}
    </PanelShell>
  )
}

function GeneralTab({ projectId }: { projectId: string }) {
  const { data, isPending, error } = useProjectSettings(projectId)
  const update = useUpdateProjectSettings(projectId)
  const archive = useArchiveProject(projectId)
  const download = useDownloadProject(projectId)

  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [visibility, setVisibility] = useState<AppVisibility>("private")
  const [seoTitle, setSeoTitle] = useState("")
  const [seoDescription, setSeoDescription] = useState("")
  const [analyticsId, setAnalyticsId] = useState("")
  const [allowIndexing, setAllowIndexing] = useState(true)

  const [lastSync, setLastSync] = useState<string | null>(null)
  if (data) {
    const stamp = `${data.projectId}:${data.updatedAt}`
    if (lastSync !== stamp) {
      setLastSync(stamp)
      setName(data.name)
      setDescription(data.description)
      setVisibility(data.appVisibility)
      setSeoTitle(data.seoTitle ?? "")
      setSeoDescription(data.seoDescription ?? "")
      setAnalyticsId(data.analyticsId ?? "")
      setAllowIndexing(data.allowIndexing)
    }
  }

  const handleSave = async () => {
    try {
      await update.mutateAsync({
        name,
        description,
        appVisibility: visibility,
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        analyticsId: analyticsId.trim() || null,
        allowIndexing,
      })
      toast.success("Settings saved")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save")
    }
  }

  const handleArchive = async () => {
    const ok = window.confirm(
      "Archive this project? It will be hidden from the workspace but data is kept.",
    )
    if (!ok) return
    try {
      await archive.mutateAsync()
      toast.success("Project archived")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to archive")
    }
  }

  if (isPending) return <PanelLoadingRows rows={5} />
  if (error)
    return <PanelErrorState message={error.message ?? "Failed to load settings"} />

  return (
    <div className="space-y-4 p-4">
      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Project name
        </label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Description
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="w-full resize-none rounded-md border border-border/60 bg-background px-3 py-2 text-[12px] outline-none focus:ring-2 focus:ring-ring/30"
        />
      </div>

      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Visibility
        </label>
        <Select value={visibility} onValueChange={(v) => setVisibility(v as AppVisibility)}>
          <SelectTrigger className="h-9 text-[12px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="private">Private</SelectItem>
            <SelectItem value="unlisted">Unlisted</SelectItem>
            <SelectItem value="public">Public</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <PanelSectionHeader>SEO</PanelSectionHeader>

      <div className="space-y-3 px-0">
        <Input
          value={seoTitle}
          onChange={(e) => setSeoTitle(e.target.value)}
          placeholder="SEO title"
        />
        <textarea
          value={seoDescription}
          onChange={(e) => setSeoDescription(e.target.value)}
          rows={2}
          placeholder="SEO description"
          className="w-full resize-none rounded-md border border-border/60 bg-background px-3 py-2 text-[12px] outline-none focus:ring-2 focus:ring-ring/30"
        />
        <label className="flex items-center justify-between rounded-md border border-border/60 bg-muted/30 px-3 py-2.5">
          <div>
            <p className="text-[12.5px] font-medium text-foreground">Allow search indexing</p>
            <p className="text-[10.5px] text-muted-foreground">
              Emits a noindex meta tag when off.
            </p>
          </div>
          <input
            type="checkbox"
            checked={allowIndexing}
            onChange={(e) => setAllowIndexing(e.target.checked)}
            className="h-4 w-4 cursor-pointer accent-primary"
          />
        </label>
      </div>

      <PanelSectionHeader>Analytics</PanelSectionHeader>

      <Input
        value={analyticsId}
        onChange={(e) => setAnalyticsId(e.target.value)}
        placeholder="G-XXXXXXXXXX or yourdomain.com"
      />
      <p className="text-[10.5px] leading-snug text-muted-foreground">
        Enter a <span className="font-medium">GA4 measurement ID</span> (G-...) or
        a <span className="font-medium">Plausible domain</span>. Applied on next build.
      </p>

      <Button size="sm" className="w-full" onClick={handleSave} disabled={update.isPending}>
        <Save className="h-3.5 w-3.5" />
        {update.isPending ? "Saving…" : "Save"}
      </Button>

      <PanelSectionHeader>Export</PanelSectionHeader>

      <Button
        size="sm"
        variant="outline"
        onClick={() => {
          download.mutate(undefined, {
            onSuccess: () => toast.success("Download started"),
            onError: (err) => toast.error(err.message),
          })
        }}
        disabled={download.isPending}
        className="w-full"
      >
        <Download className="h-3.5 w-3.5" />
        {download.isPending ? "Preparing download…" : "Download Code"}
      </Button>
      <p className="text-[10.5px] leading-snug text-muted-foreground">
        Download the full project source code as a .zip file.
      </p>

      <PanelSectionHeader>Danger zone</PanelSectionHeader>

      <Button
        size="sm"
        variant="outline"
        onClick={handleArchive}
        disabled={archive.isPending}
        className="w-full border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
      >
        <Archive className="h-3.5 w-3.5" />
        Archive project
      </Button>
    </div>
  )
}

function BrandingTab({ projectId }: { projectId: string }) {
  const { data, isPending, error } = useProjectBranding(projectId)
  const update = useUpdateProjectBranding(projectId)

  const [primary, setPrimary] = useState("")
  const [secondary, setSecondary] = useState("")
  const [accent, setAccent] = useState("")
  const [fontFamily, setFontFamily] = useState("")

  const [lastSync, setLastSync] = useState<string | null>(null)
  if (data) {
    const stamp = `${data.projectId}:${data.updatedAt}`
    if (lastSync !== stamp) {
      setLastSync(stamp)
      setPrimary(data.primaryColor ?? "")
      setSecondary(data.secondaryColor ?? "")
      setAccent(data.accentColor ?? "")
      setFontFamily(data.fontFamily ?? "")
    }
  }

  const handleSave = async () => {
    try {
      await update.mutateAsync({
        primaryColor: primary.trim() || null,
        secondaryColor: secondary.trim() || null,
        accentColor: accent.trim() || null,
        fontFamily: fontFamily.trim() || null,
      })
      toast.success("Branding saved")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save")
    }
  }

  if (isPending) return <PanelLoadingRows rows={4} />
  if (error)
    return <PanelErrorState message={error.message ?? "Failed to load branding"} />

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-start gap-2 rounded-md border border-border/60 bg-muted/30 p-3">
        <Palette className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Colors flow into the generated app&apos;s design tokens.
        </p>
      </div>

      <ColorField label="Primary color" value={primary} onChange={setPrimary} />
      <ColorField label="Secondary color" value={secondary} onChange={setSecondary} />
      <ColorField label="Accent color" value={accent} onChange={setAccent} />

      <div>
        <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Font family
        </label>
        <Input
          value={fontFamily}
          onChange={(e) => setFontFamily(e.target.value)}
          placeholder="Inter, system-ui, sans-serif"
        />
      </div>

      <Button size="sm" className="w-full" onClick={handleSave} disabled={update.isPending}>
        <Save className="h-3.5 w-3.5" />
        {update.isPending ? "Saving…" : "Save"}
      </Button>
    </div>
  )
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  const hex = useMemo(() => (value.startsWith("#") ? value : `#${value || "ffffff"}`), [value])
  return (
    <div>
      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hex.slice(0, 7)}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-12 shrink-0 cursor-pointer rounded-md border border-border/60 bg-background"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#6366f1"
        />
      </div>
    </div>
  )
}

function VersionsTab({ projectId }: { projectId: string }) {
  const { data, isPending, error, refetch, isFetching } = useProjectVersions(projectId, {
    limit: 50,
  })

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-border/40 px-4 py-2">
        <div className="flex items-center gap-2">
          <History className="h-4 w-4 text-muted-foreground" />
          <span className="text-[11px] font-medium text-muted-foreground">
            {data?.length ?? 0} versions
          </span>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          disabled={isFetching}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-background px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted/60 disabled:opacity-60"
        >
          <RefreshCw className={`h-3 w-3 ${isFetching ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>
      {isPending ? (
        <PanelLoadingRows rows={6} />
      ) : error ? (
        <PanelErrorState message={error.message ?? "Failed to load versions"} />
      ) : !data || data.length === 0 ? (
        <div className="px-4 py-6 text-center text-[11.5px] text-muted-foreground">
          No generations yet. Ask the AI to build something and versions will show up here.
        </div>
      ) : (
        <ul className="flex-1 overflow-y-auto">
          {data.map((v) => (
            <li
              key={v.id}
              className="border-b border-border/30 px-4 py-2.5 text-[11.5px]"
            >
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">{v.model}</span>
                <span className="text-[10px] text-muted-foreground">
                  {new Date(v.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}{" "}
                  {new Date(v.createdAt).toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
              {v.summary ? (
                <p className="mt-0.5 line-clamp-2 text-[10.5px] text-muted-foreground">
                  {v.summary}
                </p>
              ) : null}
              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                <span className="uppercase tracking-wide">{v.status}</span>
                {v.build ? <span>· build {v.build.status}</span> : null}
                {v.durationMs ? <span>· {Math.round(v.durationMs / 100) / 10}s</span> : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
