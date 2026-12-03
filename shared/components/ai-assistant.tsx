"use client"

import { useState, useRef, useEffect } from "react"
import { toast } from "sonner"
import { motion, AnimatePresence } from "motion/react"
import {
  MessageCircle,
  X,
  Send,
  Trash2,
  Bot,
  User,
  Sparkles,
} from "lucide-react"
import { useQueryClient } from "@tanstack/react-query"
import { Spinner } from "@/shared/components/ui/spinner"
import { clearAiChatAction, getOrCreateAiChatAction } from "@/features/workspace/actions/workspace-actions"
import { workspaceQueryKeys } from "@/features/workspace/query-keys"
import { useAiChatMessagesInfinite } from "@/features/workspace/store"

type StreamDeltaHandler = (_delta: string) => void

async function streamWorkspaceAiChat(
  chatId: string,
  content: string,
  onDelta: StreamDeltaHandler,
): Promise<void> {
  const res = await fetch("/api/workspace/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chatId, content }),
  })

  if (!res.ok) {
    const errBody = (await res.json().catch(() => null)) as { error?: string } | null
    throw new Error(errBody?.error ?? `Request failed (${res.status})`)
  }

  const reader = res.body?.getReader()
  if (!reader) {
    throw new Error("No response stream")
  }

  const decoder = new TextDecoder()
  let carry = ""

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    carry += decoder.decode(value, { stream: true })
    const blocks = carry.split("\n\n")
    carry = blocks.pop() ?? ""
    for (const block of blocks) {
      const lines = block.split("\n")
      for (const line of lines) {
        const trimmed = line.trim()
        if (!trimmed.startsWith("data:")) continue
        const payload = trimmed.slice(5).trim()
        try {
          const ev = JSON.parse(payload) as {
            type?: string
            text?: string
            message?: string
          }
          if (ev.type === "delta" && typeof ev.text === "string") {
            onDelta(ev.text)
          }
          if (ev.type === "error") {
            throw new Error(typeof ev.message === "string" ? ev.message : "Stream error")
          }
        } catch (e) {
          if (e instanceof SyntaxError) continue
          throw e
        }
      }
    }
  }
}

export default function AiAssistant() {
  const qc = useQueryClient()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState("")
  const [generating, setGenerating] = useState(false)
  const [chatId, setChatId] = useState<string | null>(null)
  const [pendingUser, setPendingUser] = useState<string | null>(null)
  const [streamingAssistant, setStreamingAssistant] = useState("")
  const messagesEndRef = useRef<HTMLDivElement>(null)

  const { messages, refresh } = useAiChatMessagesInfinite(chatId, open)

  useEffect(() => {
    if (!open || chatId) return
    getOrCreateAiChatAction()
      .then((r) => {
        if (!r.ok) {
          toast.error(r.error)
          return
        }
        setChatId(r.data)
      })
      .catch(() => toast.error("Failed to initialize chat"))
  }, [open, chatId])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages, generating, pendingUser, streamingAssistant])

  const handleSend = async () => {
    if (!input.trim() || !chatId || generating) return

    const userMessage = input.trim()
    setInput("")
    setPendingUser(userMessage)
    setStreamingAssistant("")
    setGenerating(true)

    try {
      await streamWorkspaceAiChat(chatId, userMessage, (delta) => {
        setStreamingAssistant((s) => s + delta)
      })
      setPendingUser(null)
      setStreamingAssistant("")
      await refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to get response")
      setPendingUser(null)
      setStreamingAssistant("")
    } finally {
      setGenerating(false)
    }
  }

  const handleClear = async () => {
    if (!chatId) return
    try {
      const r = await clearAiChatAction(chatId)
      if (!r.ok) {
        toast.error(r.error)
        return
      }
      setPendingUser(null)
      setStreamingAssistant("")
      await qc.invalidateQueries({ queryKey: workspaceQueryKeys.aiChatMessages(chatId) })
    } catch {
      toast.error("Failed to clear chat")
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      void handleSend()
    }
  }

  const list = messages ?? []
  const showEmpty =
    list.length === 0 && !pendingUser && !streamingAssistant && !generating && messages !== undefined

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            initial={{ scale: 0, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0, opacity: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            type="button"
            onClick={() => setOpen(true)}
            className="fixed bottom-6 right-6 z-50 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-foreground text-background shadow-lg transition-transform hover:scale-105 active:scale-95"
          >
            <MessageCircle className="h-6 w-6" />
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed bottom-6 right-6 z-50 flex h-[540px] w-[min(100vw-3rem,380px)] flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl"
          >
            <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground text-background">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold leading-tight">Nexium AI</h3>
                  <p className="text-[11px] text-muted-foreground">Your AI assistant</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleClear()}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  title="Clear chat"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
              {messages === undefined && (
                <div className="flex justify-center py-8">
                  <Spinner className="h-6 w-6 text-muted-foreground" />
                </div>
              )}

              {showEmpty && (
                <div className="flex h-full flex-col items-center justify-center px-6 text-center">
                  <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-foreground/5">
                    <Bot className="h-6 w-6 text-muted-foreground" />
                  </div>
                  <p className="mb-1 text-sm font-medium">How can I help you?</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Ask me anything about building your project, design, or web development.
                  </p>
                </div>
              )}

              {list.map((msg) => (
                <div
                  key={msg._id}
                  className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : ""}`}
                >
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      msg.role === "user"
                        ? "bg-foreground text-background"
                        : "bg-foreground/5 text-foreground"
                    }`}
                  >
                    {msg.role === "user" ? (
                      <User className="h-3.5 w-3.5" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div
                    className={`max-w-[75%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "rounded-br-md bg-foreground text-background"
                        : "rounded-bl-md bg-muted"
                    }`}
                  >
                    {msg.content}
                  </div>
                </div>
              ))}

              {pendingUser ? (
                <div className="flex flex-row-reverse gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-foreground text-background">
                    <User className="h-3.5 w-3.5" />
                  </div>
                  <div className="max-w-[75%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-foreground px-4 py-2.5 text-sm leading-relaxed text-background">
                    {pendingUser}
                  </div>
                </div>
              ) : null}

              {streamingAssistant ? (
                <div className="flex gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-foreground">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                  <div className="max-w-[75%] whitespace-pre-wrap break-words rounded-2xl rounded-bl-md bg-muted px-4 py-2.5 text-sm leading-relaxed">
                    {streamingAssistant}
                  </div>
                </div>
              ) : null}

              {generating && !streamingAssistant && !pendingUser ? (
                <div className="flex gap-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-foreground/5 text-foreground">
                    <Bot className="h-3.5 w-3.5" />
                  </div>
                  <div className="rounded-2xl rounded-bl-md bg-muted px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Spinner className="h-3.5 w-3.5" />
                      <span className="text-xs text-muted-foreground">Thinking...</span>
                    </div>
                  </div>
                </div>
              ) : null}

              <div ref={messagesEndRef} />
            </div>

            <div className="shrink-0 border-t border-border px-4 pb-4 pt-2">
              <div className="flex items-end gap-2 rounded-xl border border-border bg-background p-1.5">
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask Nexium AI..."
                  rows={1}
                  className="max-h-24 flex-1 resize-none border-none bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground/50"
                />
                <button
                  type="button"
                  onClick={() => void handleSend()}
                  disabled={!input.trim() || generating}
                  className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-foreground text-background transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
