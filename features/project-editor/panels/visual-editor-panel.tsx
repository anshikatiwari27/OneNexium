"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Paintbrush, Wand2, MousePointerClick } from "lucide-react"

import { Button } from "@/shared/components/ui/button"

import {
  PanelShell,
} from "./_shared/panel-shell"
import { dispatchChatPrompt } from "./_shared/chat-prompt-bridge"

export default function VisualEditorPanel({
  projectId: _projectId,
}: {
  projectId: string
}) {
  const [change, setChange] = useState("")

  const handleApply = () => {
    const text = change.trim()
    if (!text) {
      toast.info("Describe the change you want to make first.")
      return
    }
    dispatchChatPrompt({
      prompt: `Using the currently selected element in the live preview, ${text}`,
      source: "visual-editor:describe",
      autoSubmit: false,
    })
    toast.success("Change sent to the AI chat")
    setChange("")
  }

  return (
    <PanelShell
      icon={Paintbrush}
      title="Visual Editor"
      footer="Click any element in the preview to inspect it. Edits are applied by the AI in the chat pane."
    >
      <div className="space-y-4 p-4">
        <div className="rounded-lg border border-border/60 bg-muted/30 p-3">
          <div className="flex items-start gap-2">
            <MousePointerClick className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div className="text-[11.5px] leading-relaxed text-muted-foreground">
              Edit mode is <span className="font-medium text-foreground">on</span>.
              Hover over the preview to outline blocks; click one to select it.
            </div>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
            Describe the change
          </label>
          <textarea
            value={change}
            onChange={(e) => setChange(e.target.value)}
            rows={5}
            placeholder='e.g. "make the headline larger and center it" or "swap the primary color for emerald"'
            className="w-full resize-none rounded-md border border-border/60 bg-background px-3 py-2 text-[12px] outline-none transition-shadow focus:ring-2 focus:ring-ring/30"
          />
          <Button
            size="sm"
            className="mt-2 w-full"
            onClick={handleApply}
            disabled={!change.trim()}
          >
            <Wand2 className="h-3.5 w-3.5" />
            Apply with AI
          </Button>
        </div>

        <div className="rounded-lg border border-dashed border-border/60 p-3 text-[11px] leading-relaxed text-muted-foreground">
          Tip: selecting an element in the preview will include its path + text
          in the prompt automatically.
        </div>
      </div>
    </PanelShell>
  )
}
