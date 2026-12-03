"use client"

import { useMemo, useState } from "react"
import { Component, Search, Sparkles } from "lucide-react"

import { useComponentsLibrary } from "@/features/project-editor/lib/project-panel-hooks"
import { dispatchChatPrompt } from "./_shared/chat-prompt-bridge"
import { Input } from "@/shared/components/ui/input"
import type { ComponentLibraryItem } from "@/server/project/components-library"

import {
  PanelShell,
  PanelEmpty,
  PanelErrorState,
  PanelLoadingRows,
  PanelSectionHeader,
} from "./_shared/panel-shell"

export default function ComponentsPanel({ projectId }: { projectId: string }) {
  const { data, isPending, error } = useComponentsLibrary(projectId)
  const [search, setSearch] = useState("")

  const grouped = useMemo(() => {
    if (!data) return [] as Array<{ category: string; items: ComponentLibraryItem[] }>
    const q = search.trim().toLowerCase()
    const filtered = q
      ? data.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.description.toLowerCase().includes(q) ||
            c.tags?.some((t) => t.toLowerCase().includes(q)),
        )
      : data
    const byCat = new Map<string, ComponentLibraryItem[]>()
    for (const c of filtered) {
      const list = byCat.get(c.category) ?? []
      list.push(c)
      byCat.set(c.category, list)
    }
    return Array.from(byCat.entries()).map(([category, items]) => ({
      category,
      items,
    }))
  }, [data, search])

  const handleInsert = (item: ComponentLibraryItem) => {
    dispatchChatPrompt({
      prompt: item.prompt,
      source: `components-library:${item.id}`,
      autoSubmit: false,
    })
  }

  return (
    <PanelShell
      icon={Component}
      title="Components"
      footer="Click any component to drop the prompt into the AI chat."
    >
      <div className="sticky top-0 z-[1] border-b border-border/40 bg-card/95 px-3 py-2 backdrop-blur">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/70" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search components"
            className="h-8 pl-8 text-[12px]"
          />
        </div>
      </div>

      {isPending ? (
        <PanelLoadingRows rows={6} />
      ) : error ? (
        <PanelErrorState message={error.message ?? "Failed to load components"} />
      ) : grouped.length === 0 ? (
        <PanelEmpty title="No matches" description="Try a different search." />
      ) : (
        grouped.map((group) => (
          <div key={group.category}>
            <PanelSectionHeader>{group.category.replace(/-/g, " ")}</PanelSectionHeader>
            <ul className="flex flex-col">
              {group.items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handleInsert(item)}
                    className="group flex w-full cursor-pointer items-start gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/50"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border/50 bg-muted/30">
                      <Component className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-medium text-foreground">
                        {item.name}
                      </p>
                      <p className="line-clamp-2 text-[10.5px] leading-snug text-muted-foreground">
                        {item.description}
                      </p>
                    </div>
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground/40 transition-colors group-hover:text-primary" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </PanelShell>
  )
}
