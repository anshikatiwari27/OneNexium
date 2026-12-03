"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"
import {
  Image as ImageIcon,
  FileText,
  Film,
  Type,
  Upload,
  Trash2,
  Copy,
} from "lucide-react"

import {
  useProjectAssets,
  useDeleteProjectAsset,
  uploadProjectAsset,
} from "@/features/project-editor/lib/project-panel-hooks"
import { Button } from "@/shared/components/ui/button"

import {
  PanelShell,
  PanelEmpty,
  PanelErrorState,
  PanelLoadingRows,
} from "./_shared/panel-shell"
import { useQueryClient } from "@tanstack/react-query"
import { projectQueryKeys } from "@/features/project-editor/lib/project-query-keys"

function kindIcon(kind: string): React.ComponentType<{ className?: string }> {
  if (kind === "image") return ImageIcon
  if (kind === "video") return Film
  if (kind === "font") return Type
  return FileText
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export default function AssetsPanel({ projectId }: { projectId: string }) {
  const qc = useQueryClient()
  const { data, isPending, error } = useProjectAssets(projectId)
  const deleteAsset = useDeleteProjectAsset(projectId)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        await uploadProjectAsset(projectId, file)
      }
      toast.success(
        files.length === 1 ? "Asset uploaded" : `${files.length} assets uploaded`,
      )
      await qc.invalidateQueries({ queryKey: projectQueryKeys.assets(projectId) })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed")
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const handleDelete = async (id: string, name: string) => {
    const ok = window.confirm(`Delete "${name}"? This cannot be undone.`)
    if (!ok) return
    try {
      await deleteAsset.mutateAsync({ assetId: id })
      toast.success("Asset deleted")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete asset")
    }
  }

  const handleCopyUrl = async (url: string | null) => {
    if (!url) {
      toast.info("Public URL not available yet.")
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      toast.success("URL copied")
    } catch {
      toast.error("Copy failed")
    }
  }

  const action = (
    <button
      type="button"
      onClick={() => fileInputRef.current?.click()}
      disabled={uploading}
      className="flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-background px-2 text-[11px] font-medium text-foreground transition-colors hover:bg-muted/60 disabled:opacity-60"
    >
      <Upload className="h-3 w-3" />
      {uploading ? "Uploading…" : "Upload"}
    </button>
  )

  return (
    <PanelShell
      icon={ImageIcon}
      title="Assets"
      action={action}
      footer="Max 25 MB per file. Files are stored in S3 and served from the project CDN."
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        hidden
        onChange={(e) => handleUpload(e.target.files)}
      />

      {isPending ? (
        <PanelLoadingRows rows={5} />
      ) : error ? (
        <PanelErrorState message={error.message ?? "Failed to load assets"} />
      ) : !data || data.length === 0 ? (
        <PanelEmpty
          title="No assets yet"
          description="Upload images, videos, docs, or fonts to use in your project."
        >
          <Button size="sm" onClick={() => fileInputRef.current?.click()}>
            Upload asset
          </Button>
        </PanelEmpty>
      ) : (
        <ul className="divide-y divide-border/40">
          {data.map((a) => {
            const Icon = kindIcon(a.kind)
            return (
              <li key={a.id} className="flex items-center gap-2 px-3 py-2.5">
                {a.kind === "image" && a.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={a.url}
                    alt={a.name}
                    className="h-9 w-9 shrink-0 rounded-md border border-border/50 bg-muted object-cover"
                    loading="lazy"
                  />
                ) : (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border/50 bg-muted/30">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium text-foreground">
                    {a.name}
                  </p>
                  <p className="truncate text-[10px] text-muted-foreground">
                    {a.kind} · {formatBytes(a.bytes)}
                  </p>
                </div>
                <button
                  type="button"
                  title="Copy URL"
                  onClick={() => handleCopyUrl(a.url)}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Delete"
                  onClick={() => handleDelete(a.id, a.name)}
                  className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </PanelShell>
  )
}
