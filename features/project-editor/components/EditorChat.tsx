"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useRouter, useSearchParams } from "next/navigation"
import { motion } from "motion/react"
import { toast } from "sonner"
import { Sparkles, ArrowUp, Loader2, Info } from "lucide-react"

import { useSession } from "next-auth/react"

import { BRAND_GRADIENT } from "@/shared/lib/brand"
import {
  useProjectMessages,
  useWorkspaceProject,
  invalidateAllWorkspaceProjectQueries,
} from "@/features/workspace/store"
import { workspaceQueryKeys } from "@/features/workspace/query-keys"

import {
  useEditorStreamActions,
  useEditorStreamMeta,
} from "../context/editor-stream-context"
import { EditorChatViewerProvider } from "../context/editor-chat-viewer-context"
import { EditorChatThread } from "./editor-chat-thread"
import { useChatPromptSubscription } from "../panels/_shared/chat-prompt-bridge"
import { BuilderModeBanner } from "./BuilderModeBanner"
import { RequirementsConfirmCard } from "./RequirementsConfirmCard"
import { PlanApprovalCard } from "./PlanApprovalCard"
import { QuestionCard } from "./QuestionCard"
import { AskModeSkipCard } from "./AskModeSkipCard"

const QUICK_ACTIONS = [
  "Add a contact form",
  "Change the color scheme",
  "Add a pricing section",
  "Make it more modern",
] as const

/**
 * AI chat shell: composer, effects, and URL/bootstrap helpers subscribe only to
 * **meta + actions** (`useEditorStreamMeta` / `useEditorStreamActions`). The
 * transcript body lives in `EditorChatThread`, which isolates high-frequency
 * `text` updates to the streaming subtree + memoized history list.
 */
export default function EditorChat({ projectId }: { projectId: string }) {
  const { data: session } = useSession()
  const viewerDisplayName = useMemo(() => {
    const name = session?.user?.name?.trim()
    if (name) return name
    const email = session?.user?.email?.trim()
    if (email) return email
    return "You"
  }, [session?.user?.name, session?.user?.email])
  const viewerImage = session?.user?.image

  const project = useWorkspaceProject(projectId)
  const searchParams = useSearchParams()
  const bootstrapFromUrl = searchParams.get("bootstrap") === "1"

  const projectRowLoading = project === undefined
  const firstBuildInProgress =
    (projectRowLoading && bootstrapFromUrl) ||
    (project != null &&
      (project.status === "generating" || project.status === "building"))
  const messagePoll =
    (projectRowLoading && bootstrapFromUrl) ||
    (project != null &&
      (project.status === "generating" || project.status === "building"))
      ? 2500
      : false

  const { messages, loadOlder, hasOlder, loadingOlder } = useProjectMessages(
    projectId,
    { pollIntervalMs: messagePoll },
  )
  const qc = useQueryClient()
  const router = useRouter()
  const { send } = useEditorStreamActions()
  const streamMeta = useEditorStreamMeta()

  const [input, setInput] = useState("")
  const inputRef = useRef(input)
  inputRef.current = input
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottomRef = useRef(true)
  const textareaRef = useRef<HTMLTextAreaElement>(null)

  const onDone = useCallback(async () => {
    await qc.invalidateQueries({
      queryKey: workspaceQueryKeys.projectMessages(projectId),
    })
    await invalidateAllWorkspaceProjectQueries(qc)
  }, [projectId, qc])

  const builderMode = project?.builderMode ?? streamMeta.builderMode ?? null

  const [pendingQuestions, setPendingQuestions] = useState<typeof streamMeta.aiQuestions>([])
  useEffect(() => {
    if (streamMeta.aiQuestions.length > 0) {
      setPendingQuestions(streamMeta.aiQuestions)
    } else if (streamMeta.streaming) {
      setPendingQuestions([])
    }
  }, [streamMeta.aiQuestions, streamMeta.streaming])

  const handleSend = useCallback(
    async (text?: string, overrideMode?: "ask" | "plan" | "build" | "confirm_requirements" | "approve_plan") => {
      const content = (text ?? inputRef.current).trim()
      if (!content || streamMeta.streaming) return
      if (!project) return
      if (project.status === "generating" || project.status === "building")
        return
      stickToBottomRef.current = true
      setInput("")

      const mode = overrideMode ?? (
        builderMode === "asking" || builderMode === "ask_complete" ? "ask" as const :
        builderMode === "plan_complete" ? "plan" as const :
        undefined
      )

      try {
        await send({ projectId, message: content, ...(mode ? { mode } : {}) }, { onDone })
      } catch (err) {
        console.error("[editor-chat] send failed:", err)
        toast.error("We couldn't send your message.", {
          description: "Please try again in a moment.",
        })
      }
    },
    [builderMode, onDone, project, projectId, send, streamMeta.streaming],
  )

  const handleConfirmRequirements = useCallback(() => {
    void handleSend("I confirm these requirements. Please proceed to planning.", "confirm_requirements")
  }, [handleSend])

  const handleApprovePlan = useCallback(() => {
    void handleSend("I approve this plan. Please start building.", "approve_plan")
  }, [handleSend])

  const handleRevisePlan = useCallback(() => {
    textareaRef.current?.focus()
  }, [])

  const handleQuestionSubmit = useCallback(
    (answers: Array<{ question: string; answer: string }>) => {
      setPendingQuestions([])
      const formatted = answers
        .map((a, i) => `${i + 1}. ${a.question}\n→ ${a.answer}`)
        .join("\n\n")
      void handleSend(formatted)
    },
    [handleSend],
  )

  const handleQuestionDismiss = useCallback(() => {
    setPendingQuestions([])
    textareaRef.current?.focus()
  }, [])

  const handleSkipToPlanning = useCallback(() => {
    void handleSend(
      "Based on our conversation so far, please proceed to planning with the requirements gathered.",
      "confirm_requirements",
    )
  }, [handleSend])

  const handleSkipToBuilding = useCallback(() => {
    void handleSend(
      "Based on our conversation so far, please skip planning and start building directly.",
      "approve_plan",
    )
  }, [handleSend])

  const errorSignature = streamMeta.error
    ? `${streamMeta.error.code}:${streamMeta.error.message}`
    : null
  useEffect(() => {
    if (!streamMeta.error) return
    toast.error(streamMeta.error.message, {
      description: streamMeta.error.hint,
    })
  }, [errorSignature, streamMeta.error])

  useEffect(() => {
    if (!streamMeta.liveUrl) return
    void invalidateAllWorkspaceProjectQueries(qc)
  }, [qc, streamMeta.liveUrl])

  useEffect(() => {
    if (!streamMeta.builderMode) return
    void invalidateAllWorkspaceProjectQueries(qc)
  }, [qc, streamMeta.builderMode])

  const bootstrap = searchParams?.get("bootstrap")
  const bootstrapStrippedRef = useRef(false)
  useEffect(() => {
    if (bootstrap !== "1" || bootstrapStrippedRef.current) return
    if (!project) return
    if (project.status === "generating" || project.status === "building") return
    bootstrapStrippedRef.current = true
    const params = new URLSearchParams(searchParams?.toString() ?? "")
    params.delete("bootstrap")
    router.replace(`?${params.toString()}`)
  }, [bootstrap, project, router, searchParams])

  const seed = searchParams?.get("seed") ?? null
  const urlMode = searchParams?.get("mode") ?? null
  const seedConsumedRef = useRef(false)
  useEffect(() => {
    if (searchParams?.get("bootstrap") === "1") return
    if (!seed || seedConsumedRef.current) return
    if (messages === undefined) return
    if (!project) return
    if (project.status === "generating" || project.status === "building") return
    if ((messages?.length ?? 0) > 0) {
      seedConsumedRef.current = true
      return
    }
    seedConsumedRef.current = true
    const params = new URLSearchParams(searchParams?.toString() ?? "")
    params.delete("seed")
    params.delete("mode")
    router.replace(`?${params.toString()}`)
    const seedMode = urlMode === "ask" ? "ask" as const : undefined
    const t = setTimeout(() => {
      void handleSend(seed, seedMode)
    }, 0)
    return () => clearTimeout(t)
  }, [handleSend, messages, project, router, searchParams, seed, urlMode])

  useChatPromptSubscription(
    useCallback(
      (detail) => {
        if (detail.autoSubmit) {
          void handleSend(detail.prompt)
          return
        }
        setInput((prev) => (prev ? `${prev}\n\n${detail.prompt}` : detail.prompt))
        setTimeout(() => {
          const el = textareaRef.current
          if (!el) return
          el.focus()
          el.setSelectionRange(el.value.length, el.value.length)
        }, 0)
      },
      [handleSend],
    ),
  )

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  const list = useMemo(() => messages ?? [], [messages])
  const hasMessages = list.length > 0
  const isSending = streamMeta.streaming
  const projectBlocksComposer =
    project === undefined ||
    project === null ||
    project.status === "generating" ||
    project.status === "building"
  const composerLocked = isSending || projectBlocksComposer
  const projectTitle = project?.name ?? "this project"

  const onQuickAction = useCallback(
    (action: string) => {
      void handleSend(action)
    },
    [handleSend],
  )

  return (
    <motion.aside
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="flex h-[min(40vh,380px)] min-h-[260px] w-full shrink-0 flex-col border-b border-border/60 bg-card shadow-[var(--nx-card-shadow)] lg:h-full lg:min-h-0 lg:w-[min(400px,38vw)] lg:min-w-[300px] lg:max-w-[440px] lg:border-b-0 lg:border-r lg:border-border/60"
    >
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-gradient-to-b from-card to-card/95 px-3 backdrop-blur-sm sm:h-[52px] sm:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-md ring-1 ring-white/15"
            style={{ background: BRAND_GRADIENT }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="font-heading text-xs font-semibold tracking-tight text-foreground">
              AI assistant
            </p>
            <p className="truncate text-[10px] text-muted-foreground">
              Iterates on your site in this project
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            toast.info("Chat history is saved with your workspace project.")
          }
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-transparent text-muted-foreground transition-colors hover:border-border/60 hover:bg-muted/50 hover:text-foreground"
          title="About this chat"
        >
          <Info className="h-4 w-4" />
        </button>
      </div>

      <BuilderModeBanner mode={builderMode} />

      <EditorChatViewerProvider
        displayName={viewerDisplayName}
        image={viewerImage}
      >
        <EditorChatThread
          scrollRef={scrollRef}
          stickToBottomRef={stickToBottomRef}
          loadingOlder={loadingOlder}
          hasOlder={hasOlder}
          loadOlder={loadOlder}
          projectRowLoading={projectRowLoading}
          bootstrapFromUrl={bootstrapFromUrl}
          firstBuildInProgress={firstBuildInProgress}
          hasMessages={hasMessages}
          messagesReady={messages !== undefined}
          messagesLength={list.length}
          list={list}
          project={project}
          projectTitle={projectTitle}
          isSending={isSending}
          quickActions={QUICK_ACTIONS}
          onQuickAction={onQuickAction}
        >
          {pendingQuestions.length > 0 &&
            !isSending &&
            builderMode !== "ask_complete" && (
              <QuestionCard
                questions={pendingQuestions}
                onSubmit={handleQuestionSubmit}
                onDismiss={handleQuestionDismiss}
                disabled={isSending}
              />
            )}

          {builderMode === "asking" &&
            !isSending &&
            pendingQuestions.length === 0 &&
            list.length >= 4 && (
              <AskModeSkipCard
                onSkipToPlanning={handleSkipToPlanning}
                onSkipToBuilding={handleSkipToBuilding}
                disabled={isSending}
              />
            )}

          {builderMode === "ask_complete" && !isSending && (
            <RequirementsConfirmCard
              onConfirm={handleConfirmRequirements}
              onAddMore={() => {
                textareaRef.current?.focus()
              }}
              disabled={isSending}
            />
          )}

          {builderMode === "plan_complete" &&
            !isSending &&
            streamMeta.builderPlan && (
              <PlanApprovalCard
                plan={streamMeta.builderPlan}
                onApprove={handleApprovePlan}
                onRevise={handleRevisePlan}
                disabled={isSending}
              />
            )}

          {builderMode === "plan_complete" &&
            !isSending &&
            !streamMeta.builderPlan &&
            project?.builderContext?.plan && (
              <PlanApprovalCard
                plan={project.builderContext.plan}
                onApprove={handleApprovePlan}
                onRevise={handleRevisePlan}
                disabled={isSending}
              />
            )}
        </EditorChatThread>
      </EditorChatViewerProvider>

      <div className="shrink-0 border-t border-border/60 bg-gradient-to-t from-card to-card/90 p-3 backdrop-blur-md sm:p-4">
        <div className="relative overflow-hidden rounded-2xl border border-border/70 bg-muted/20 shadow-[var(--nx-composer-shadow)] transition-shadow focus-within:border-[var(--nx-nav-active-border)] focus-within:ring-2 focus-within:ring-[var(--nx-nav-active-bg)]">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              builderMode === "asking" || builderMode === "ask_complete"
                ? "Answer the AI's questions or add more details…"
                : builderMode === "plan_complete"
                  ? "Suggest changes to the plan…"
                  : "Describe changes, sections, or style…"
            }
            rows={2}
            disabled={composerLocked}
            className="w-full resize-none bg-transparent p-3 pr-14 text-[13px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/55 disabled:opacity-40"
          />
          <motion.button
            type="button"
            onClick={() => void handleSend()}
            disabled={!input.trim() || composerLocked}
            whileTap={{ scale: 0.9 }}
            className="absolute bottom-2.5 right-2.5 flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-white shadow-md transition-all hover:shadow-[var(--nx-shadow-primary-hover)] disabled:cursor-not-allowed disabled:opacity-25"
            style={{ background: BRAND_GRADIENT }}
            aria-label="Send message"
          >
            {isSending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowUp className="h-4 w-4" />
            )}
          </motion.button>
        </div>
        <p className="mt-2.5 text-center text-[10px] text-muted-foreground">
          <kbd className="rounded border border-border/60 bg-muted/40 px-1 py-px font-mono text-[9px]">
            Enter
          </kbd>{" "}
          to send ·{" "}
          <kbd className="rounded border border-border/60 bg-muted/40 px-1 py-px font-mono text-[9px]">
            Shift+Enter
          </kbd>{" "}
          new line
        </p>
      </div>
    </motion.aside>
  )
}
