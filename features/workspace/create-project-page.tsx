"use client"

import { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence } from "motion/react"
import { useRouter, useSearchParams } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { resolveWorkspaceTemplatePromptAction } from "@/features/templates/actions/template-catalog-actions"
import { workspaceQueryKeys } from "@/features/workspace/query-keys"
import { invalidateAllWorkspaceProjectQueries } from "@/features/workspace/store"
import { PageShell } from "@/shared/components/workspace-ui"
import {
  Plus,
  ChevronDown,
  ArrowRight,
  Globe,
  Lock,
  ShieldCheck,
  BarChart3,
  Store,
  Contact,
  Loader2,
  Check,
} from "lucide-react"

const SUGGESTION_PILLS = [
  { icon: BarChart3, text: "Create an AI SaaS dashboard" },
  { icon: Store, text: "Build an e-commerce platform" },
  { icon: Contact, text: "Design a portfolio site" },
]

type BootstrapResponse = {
  projectId?: string
  status?: string
  message?: string
  error?: { message?: string; hint?: string; code?: string } | string
  ok?: boolean
  liveUrl?: string | null
}

export default function CreateProjectPage() {
  const [prompt, setPrompt] = useState("")
  const [sourceTemplateId, setSourceTemplateId] = useState<string | null>(null)
  const [visibility, setVisibility] = useState<"public" | "private">("public")
  /** True while awaiting the short `202` from bootstrap-build (not the whole AI/build). */
  const [status, setStatus] = useState<"idle" | "generating" | "done">("idle")
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()

  useEffect(() => {
    let cancelled = false
    const q = searchParams.get("prompt")
    const tid = searchParams.get("templateId")
    const isValidTid =
      !!tid &&
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        tid,
      )

    if (isValidTid) {
      void resolveWorkspaceTemplatePromptAction(tid).then((r) => {
        if (cancelled) return
        if (r.ok) {
          setPrompt(r.data.prompt)
          setSourceTemplateId(tid)
          return
        }
        setSourceTemplateId(null)
        if (q) setPrompt(q)
      })
      return () => {
        cancelled = true
      }
    }

    const t = setTimeout(() => {
      if (q) setPrompt(q)
      setSourceTemplateId(null)
    }, 0)
    return () => clearTimeout(t)
  }, [searchParams])

  const handleGenerate = async () => {
    const trimmed = prompt.trim()
    if (!trimmed || status === "generating") return

    setStatus("generating")
    try {
      const res = await fetch("/api/projects/bootstrap-build", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name: trimmed.slice(0, 60),
          description: trimmed,
          prompt: trimmed,
          visibility,
          ...(sourceTemplateId ? { templateId: sourceTemplateId } : {}),
        }),
      })

      const payload = (await res.json().catch(() => ({}))) as BootstrapResponse

      if (res.status === 401) {
        toast.error("Please sign in to continue.")
        setStatus("idle")
        return
      }
      if (res.status === 429) {
        toast.error("You’re sending requests too quickly.", {
          description: "Please wait a few seconds and try again.",
        })
        setStatus("idle")
        return
      }
      if (res.status === 503) {
        toast.error("The AI builder isn’t configured yet.")
        setStatus("idle")
        return
      }
      if (res.status === 400) {
        const msg =
          typeof payload.error === "string"
            ? payload.error
            : typeof payload.error === "object" &&
                payload.error &&
                "message" in payload.error
              ? String((payload.error as { message?: string }).message ?? "")
              : "That request wasn’t valid."
        setStatus("idle")
        toast.error(msg)
        return
      }
      if (res.status === 504 || res.status === 502) {
        setStatus("idle")
        toast.error("The request timed out at the load balancer.", {
          description:
            "If a project was created, open it from your dashboard. Otherwise try again.",
        })
        return
      }
      if (!res.ok && res.status >= 500) {
        setStatus("idle")
        toast.error("Something went wrong. Please try again.")
        return
      }

      const projectId = payload.projectId
      if (!projectId) {
        const msg =
          (typeof payload.error === "string" ? payload.error : null) ||
          (typeof payload.error === "object" &&
          payload.error &&
          "message" in payload.error
            ? String((payload.error as { message?: string }).message ?? "")
            : null) ||
          (typeof payload.message === "string" ? payload.message : null) ||
          "Could not create the project."
        setStatus("idle")
        toast.error(msg)
        return
      }

      await invalidateAllWorkspaceProjectQueries(queryClient)
      await queryClient.invalidateQueries({
        queryKey: workspaceQueryKeys.projectsRollup(),
      })

      setStatus("done")
      if (res.status === 202) {
        toast.success("Opening your project", {
          description:
            payload.message ??
            "The AI will ask a few questions to understand your requirements.",
        })
        router.push(`/project/${projectId}?mode=ask&seed=${encodeURIComponent(trimmed)}`)
        return
      }
      if (payload.ok && payload.liveUrl) {
        toast.success("Your site is live", {
          description: payload.liveUrl,
        })
      } else if (payload.ok) {
        toast.info("Project ready", {
          description: "Open the chat to request a production build if needed.",
        })
      } else {
        const e =
          payload.error && typeof payload.error === "object"
            ? payload.error
            : null
        toast.warning(e?.message ?? "First build did not complete", {
          description: e?.hint ?? "You can continue in the editor and retry.",
        })
      }
      router.push(`/project/${projectId}`)
    } catch {
      setStatus("idle")
      toast.error("Network error while starting your project.", {
        description: "Check your connection and try again.",
      })
    }
  }

  const handleSuggestionClick = (text: string) => {
    setPrompt(text.toLowerCase() + "...")
    textareaRef.current?.focus()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      void handleGenerate()
    }
  }

  return (
    <PageShell variant="hero" width="hero">
      <div className="w-full">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.5 }}
          className="flex flex-wrap justify-center gap-3 mb-8"
        >
          {SUGGESTION_PILLS.map((pill) => (
            <button
              key={pill.text}
              onClick={() => handleSuggestionClick(pill.text)}
              disabled={status !== "idle"}
              className="px-4 py-1.5 rounded-full border border-border shadow-sm text-sm font-medium flex items-center gap-2 hover:bg-accent transition-all cursor-pointer disabled:opacity-40"
            >
              <pill.icon className="w-4 h-4 text-primary" />
              {pill.text}
            </button>
          ))}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.5 }}
          className="text-4xl sm:text-5xl font-medium leading-tight tracking-tight text-center mb-12 text-balance"
        >
          {"What will you".split("").map((char, i) => (
            <motion.span
              key={`l1-${i}`}
              initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{
                delay: 0.2 + i * 0.025,
                duration: 0.35,
                ease: "easeOut",
              }}
              className="inline-block"
              style={{ whiteSpace: char === " " ? "pre" : undefined }}
            >
              {char === " " ? "\u00A0" : char}
            </motion.span>
          ))}
          <br />
          {"build today?".split("").map((char, i) => (
            <motion.span
              key={`l2-${i}`}
              initial={{ opacity: 0, y: 24, filter: "blur(6px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              transition={{
                delay: 0.5 + i * 0.025,
                duration: 0.35,
                ease: "easeOut",
              }}
              className="inline-block"
              style={{ whiteSpace: char === " " ? "pre" : undefined }}
            >
              {char === " " ? "\u00A0" : char}
            </motion.span>
          ))}
        </motion.h1>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5 }}
          className="w-full relative"
        >
          <div className="rounded-3xl p-2 border border-border shadow-md hover:shadow-xl transition-shadow duration-300 bg-card">
            <textarea
              ref={textareaRef}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Describe the app you want to build in detail..."
              disabled={status !== "idle"}
              className="w-full bg-transparent border-none outline-none resize-none px-6 pt-6 pb-20 text-lg min-h-[160px] placeholder:text-muted-foreground/50 disabled:opacity-50"
            />

            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between bg-background/50 backdrop-blur-xl rounded-2xl p-2 border border-border">
              <div className="flex items-center gap-2">
                <button
                  disabled={status !== "idle"}
                  className="w-10 h-10 rounded-xl flex items-center justify-center hover:bg-accent hover:shadow-sm transition-all border border-transparent hover:border-border cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-[18px] h-[18px]" />
                </button>
                <button
                  onClick={() =>
                    setVisibility((v) => (v === "public" ? "private" : "public"))
                  }
                  disabled={status !== "idle"}
                  className="flex items-center gap-2 px-3 h-10 rounded-xl border border-border hover:bg-accent hover:shadow-sm transition-all text-xs font-medium cursor-pointer disabled:opacity-40"
                >
                  {visibility === "public" ? (
                    <Globe className="w-3.5 h-3.5 text-muted-foreground" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                  )}
                  {visibility === "public" ? "Public" : "Private"}
                  <ChevronDown className="w-[10px] h-[10px] ml-0.5 text-muted-foreground" />
                </button>
                <div className="hidden sm:flex items-center gap-2 px-3 h-10 rounded-xl border border-border text-xs font-medium">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  Nexium AI v4
                </div>
              </div>
              <button
                onClick={handleGenerate}
                disabled={!prompt.trim() || status !== "idle"}
                className="h-10 px-6 rounded-xl bg-foreground text-background text-sm font-semibold shadow-md hover:opacity-90 transition-all flex items-center gap-2 cursor-pointer disabled:opacity-30"
              >
                {status === "generating" ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Working…
                  </>
                ) : status === "done" ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Done
                  </>
                ) : (
                  <>
                    Generate
                    <ArrowRight className="w-3 h-3" />
                  </>
                )}
              </button>
            </div>
          </div>
          <div className="mt-4 flex justify-center items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="w-4 h-4" />
            <span>Your prompts are private and secure</span>
          </div>
        </motion.div>

        <AnimatePresence>
          {status !== "idle" && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mt-6 text-center"
            >
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-foreground/10 bg-foreground/5 text-foreground text-sm font-medium max-w-md mx-auto text-balance">
                {status === "done" ? (
                  <>
                    <Check className="w-4 h-4 shrink-0" />
                    Taking you to the project editor…
                  </>
                ) : (
                  <>
                    <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                    Creating your project — you’ll go to the editor in a
                    second to refine your requirements.
                  </>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </PageShell>
  )
}
