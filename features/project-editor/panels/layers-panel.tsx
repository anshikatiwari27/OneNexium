"use client"

import { useEffect, useState, useCallback } from "react"
import { Layers, ChevronRight, ChevronDown, RefreshCw } from "lucide-react"

import {
  PanelShell,
  PanelEmpty,
} from "./_shared/panel-shell"
import { dispatchChatPrompt } from "./_shared/chat-prompt-bridge"

/**
 * Node shape shipped from the preview iframe via postMessage. Matches the
 * contract in `public/preview-edit-mode.js` — keep them in sync.
 */
type LayerNode = {
  id: string
  tag: string
  label: string
  /** Truncated text content, useful to eyeball which block is which. */
  text?: string
  children?: LayerNode[]
}

type LayersResponse = {
  type: "nexium:layers:tree"
  nodes: LayerNode[]
}

function LayerRow({
  node,
  depth,
  onSelect,
}: {
  node: LayerNode
  depth: number
  onSelect: (node: LayerNode) => void
}) {
  const [open, setOpen] = useState(depth < 1)
  const hasChildren = !!node.children?.length

  return (
    <li>
      <div
        className="group flex cursor-pointer items-center gap-1.5 rounded-sm px-2 py-1 text-[11.5px] hover:bg-muted/60"
        style={{ paddingLeft: `${8 + depth * 14}px` }}
        onClick={() => onSelect(node)}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              setOpen((o) => !o)
            }}
            className="flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center text-muted-foreground hover:text-foreground"
          >
            {open ? (
              <ChevronDown className="h-3 w-3" />
            ) : (
              <ChevronRight className="h-3 w-3" />
            )}
          </button>
        ) : (
          <span className="h-4 w-4 shrink-0" />
        )}
        <span className="font-mono text-[10px] uppercase text-muted-foreground/80">
          {node.tag}
        </span>
        <span className="truncate text-foreground">{node.label}</span>
      </div>
      {hasChildren && open ? (
        <ul>
          {node.children!.map((c) => (
            <LayerRow key={c.id} node={c} depth={depth + 1} onSelect={onSelect} />
          ))}
        </ul>
      ) : null}
    </li>
  )
}

export default function LayersPanel({
  projectId: _projectId,
}: {
  projectId: string
}) {
  const [nodes, setNodes] = useState<LayerNode[] | null>(null)
  const [requestedAt, setRequestedAt] = useState<number | null>(null)

  const requestLayers = useCallback(() => {
    const iframe = typeof document !== "undefined"
      ? (document.querySelector("iframe") as HTMLIFrameElement | null)
      : null
    if (!iframe?.contentWindow) return
    iframe.contentWindow.postMessage(
      { type: "nexium:layers:request" },
      "*",
    )
    setRequestedAt(Date.now())
  }, [])

  useEffect(() => {
    const listener = (ev: MessageEvent<LayersResponse>) => {
      if (!ev.data || typeof ev.data !== "object") return
      if (ev.data.type !== "nexium:layers:tree") return
      if (!Array.isArray(ev.data.nodes)) return
      setNodes(ev.data.nodes)
    }
    window.addEventListener("message", listener)
    // Ask the iframe for its tree on next tick so we don't set state during
    // the effect body (React v19 rule `react-hooks/set-state-in-effect`).
    const timer = window.setTimeout(() => requestLayers(), 0)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("message", listener)
    }
  }, [requestLayers])

  const handleSelect = (node: LayerNode) => {
    dispatchChatPrompt({
      prompt: `In the preview, please update the <${node.tag}> element labeled "${node.label}" — `,
      source: `layers:${node.id}`,
      autoSubmit: false,
    })
  }

  const action = (
    <button
      type="button"
      onClick={requestLayers}
      className="flex h-7 cursor-pointer items-center gap-1 rounded-md border border-border/60 bg-background px-2 text-[11px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      title="Refresh layers"
    >
      <RefreshCw className="h-3 w-3" />
    </button>
  )

  return (
    <PanelShell icon={Layers} title="Layers" action={action}>
      {!nodes ? (
        <PanelEmpty
          title="Reading preview…"
          description={
            requestedAt
              ? "Waiting for the live preview to send its structure."
              : "The live preview will send its structure once ready."
          }
        />
      ) : nodes.length === 0 ? (
        <PanelEmpty
          title="No layers yet"
          description="Generate something and your layers will show up here."
        />
      ) : (
        <ul className="py-2">
          {nodes.map((n) => (
            <LayerRow key={n.id} node={n} depth={0} onSelect={handleSelect} />
          ))}
        </ul>
      )}
    </PanelShell>
  )
}
