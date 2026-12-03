"use client"

/**
 * Scrollable chat transcript: history list + in-flight streaming bubble.
 *
 * Subscribes to `useEditorStreamText` + `useEditorStreamMeta` so **persisted
 * message bubbles** (`ChatMessageList`) are not parented by `EditorChat` and
 * do not re-render when only assistant `text` changes. `EditorChat` uses
 * meta + actions only for composer, toasts, and effects. **User** bubbles use
 * `EditorChatViewerProvider` (session photo + display name) via `UserAvatar`.
 */
import {
  memo,
  useEffect,
  useMemo,
  type MutableRefObject,
  type RefObject,
} from "react"
import { motion, AnimatePresence } from "motion/react"
import { UserAvatar } from "@/shared/components/user-avatar"

import {
  useEditorStreamMeta,
  useEditorStreamText,
} from "../context/editor-stream-context"
import { useEditorChatViewer } from "../context/editor-chat-viewer-context"
import { StreamingMessage } from "./StreamingMessage"
import { formatDistanceToNow } from "date-fns"

import { BRAND_GRADIENT } from "@/shared/lib/brand"
import type { ProjectChatMessage } from "@/features/workspace/types"
import type { WorkspaceProject } from "@/features/workspace/types"
import type { AiStreamState } from "@/features/project-editor/lib/use-ai-stream"

import { Loader2, Bot, Sparkles } from "lucide-react"

const ChatBubble = memo(function ChatBubble({
  message,
}: {
  message: ProjectChatMessage
}) {
  const { displayName, image } = useEditorChatViewer()
  const isUser = message.role === "user"
  const timeAgo = formatDistanceToNow(new Date(message.createdAt), {
    addSuffix: true,
  })

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
      className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-xl ${
          isUser ? "" : "text-white shadow-sm ring-1 ring-white/20"
        }`}
        style={!isUser ? { background: BRAND_GRADIENT } : undefined}
      >
        {isUser ? (
          <UserAvatar
            name={displayName}
            image={image}
            size={32}
            className="rounded-xl ring-1 ring-border/60 ring-offset-0"
            imgClassName="rounded-xl"
            fallbackClassName="rounded-xl bg-muted text-muted-foreground ring-1 ring-border/60"
          />
        ) : (
          <Bot className="h-4 w-4" />
        )}
      </div>

      <div
        className={`max-w-[min(85%,20rem)] rounded-2xl px-4 py-3 text-[13px] leading-relaxed shadow-sm sm:max-w-[85%] ${
          isUser
            ? "rounded-tr-md bg-[var(--nx-nav-pill-bg)] text-foreground ring-1 ring-[var(--nx-nav-active-border)]/50"
            : "rounded-tl-md border border-border/60 bg-card/95 text-foreground/95 ring-1 ring-border/25 backdrop-blur-sm"
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.body}</p>
        <p
          className={`mt-2 text-[10px] tabular-nums ${
            isUser ? "text-right text-muted-foreground" : "text-muted-foreground"
          }`}
        >
          {timeAgo}
        </p>
      </div>
    </motion.div>
  )
})

const ChatMessageList = memo(function ChatMessageList({
  messages,
}: {
  messages: ProjectChatMessage[]
}) {
  return (
    <AnimatePresence>
      {messages.map((msg) => (
        <ChatBubble key={msg._id} message={msg} />
      ))}
    </AnimatePresence>
  )
})

const StreamingMessageFromContext = memo(function StreamingMessageFromContext() {
  const meta = useEditorStreamMeta()
  const { text } = useEditorStreamText()
  const state: AiStreamState = useMemo(
    () => ({
      ...meta,
      text,
    }),
    [meta, text],
  )
  return <StreamingMessage state={state} />
})

const SCROLL_PIN_PX = 80

export type EditorChatThreadProps = {
  scrollRef: RefObject<HTMLDivElement | null>
  stickToBottomRef: MutableRefObject<boolean>
  loadingOlder: boolean
  hasOlder: boolean
  loadOlder: () => void
  projectRowLoading: boolean
  bootstrapFromUrl: boolean
  firstBuildInProgress: boolean
  hasMessages: boolean
  messagesReady: boolean
  messagesLength: number
  list: ProjectChatMessage[]
  project: WorkspaceProject | null | undefined
  projectTitle: string
  isSending: boolean
  quickActions: readonly string[]
  onQuickAction: (action: string) => void
  children?: React.ReactNode
}

export function EditorChatThread({
  scrollRef,
  stickToBottomRef,
  loadingOlder,
  hasOlder,
  loadOlder,
  projectRowLoading,
  bootstrapFromUrl,
  firstBuildInProgress,
  hasMessages,
  messagesReady,
  messagesLength,
  list,
  project,
  projectTitle,
  isSending,
  quickActions,
  onQuickAction,
  children,
}: EditorChatThreadProps) {
  const { text } = useEditorStreamText()
  const { toolCalls, liveUrl } = useEditorStreamMeta()

  useEffect(() => {
    if (!stickToBottomRef.current) return
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messagesLength, text, toolCalls.length, liveUrl, stickToBottomRef, scrollRef])

  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const onScroll = () => {
      const { scrollTop, scrollHeight, clientHeight } = el
      const distFromBottom = scrollHeight - scrollTop - clientHeight
      stickToBottomRef.current = distFromBottom <= SCROLL_PIN_PX
      if (scrollTop < 72 && hasOlder && !loadingOlder) {
        loadOlder()
      }
    }
    el.addEventListener("scroll", onScroll, { passive: true })
    return () => el.removeEventListener("scroll", onScroll)
  }, [hasOlder, loadOlder, loadingOlder, stickToBottomRef, scrollRef])

  return (
    <div
      ref={scrollRef}
      className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain bg-gradient-to-b from-muted/15 via-transparent to-muted/10 px-3 py-4 sm:px-4"
    >
      {loadingOlder && (
        <div className="flex items-center justify-center gap-2 py-2 text-xs text-[color:var(--nx-violet)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>Loading earlier messages…</span>
        </div>
      )}

      {projectRowLoading && !bootstrapFromUrl && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-2xl border border-border/50 bg-muted/20 px-4 py-8 text-center sm:min-h-[240px]"
        >
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <h3 className="mt-4 font-heading text-base font-semibold text-foreground">
            Loading project
          </h3>
          <p className="mt-2 max-w-[280px] text-xs leading-relaxed text-muted-foreground">
            Fetching this workspace and your chat history.
          </p>
        </motion.div>
      )}

      {firstBuildInProgress && !hasMessages && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-2xl border border-border/50 bg-muted/20 px-4 py-8 text-center sm:min-h-[240px]"
        >
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
          <h3 className="mt-4 font-heading text-base font-semibold text-foreground">
            {project?.status === "building"
              ? "Building and deploying"
              : "Creating your first version"}
          </h3>
          <p className="mt-2 max-w-[280px] text-xs leading-relaxed text-muted-foreground">
            {projectRowLoading && bootstrapFromUrl
              ? "Preparing the workspace, loading the project record, and running the first AI turn on our servers. Status updates stay in this panel — messages will show as the assistant finishes each step."
              : project?.status === "building"
                ? "Compiling, deploying, and wiring your preview. The preview will update when the live URL is ready. Messages will stream here as the run completes."
                : "The assistant is generating your site from your prompt and preparing the workspace. This can take a few minutes — messages will appear here as they complete. You can use other panels in the meantime."}
          </p>
        </motion.div>
      )}

      {!firstBuildInProgress &&
        !projectRowLoading &&
        !hasMessages &&
        messagesReady &&
        !isSending && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="flex h-full min-h-[200px] flex-col items-center justify-center rounded-2xl border border-dashed border-border/60 bg-card/40 px-4 py-8 text-center ring-1 ring-border/20 sm:min-h-[240px]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-lg ring-1 ring-white/20"
              style={{ background: BRAND_GRADIENT }}
            >
              <Sparkles className="h-7 w-7" />
            </motion.div>
            <h3 className="font-heading text-base font-semibold text-foreground">
              Start building
            </h3>
            <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-muted-foreground">
              Describe what you want for{" "}
              <span className="font-medium text-foreground">{projectTitle}</span>.
              The assistant will guide layout, copy, and structure.
            </p>

            <div className="mt-8 flex max-w-sm flex-wrap justify-center gap-2">
              {quickActions.map((action, i) => (
                <motion.button
                  key={action}
                  type="button"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: 0.3 + i * 0.06, ease: "easeOut" }}
                  whileHover={{ scale: 1.04 }}
                  whileTap={{ scale: 0.97 }}
                  onClick={() => onQuickAction(action)}
                  className="cursor-pointer rounded-full border border-border/70 bg-background/80 px-3 py-1.5 text-[11px] font-medium text-muted-foreground shadow-sm transition-all hover:border-[var(--nx-nav-active-border)] hover:bg-[var(--nx-nav-pill-bg)] hover:text-foreground"
                >
                  {action}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

      <ChatMessageList messages={list} />

      <StreamingMessageFromContext />

      {children}
    </div>
  )
}
