"use client"

/**
 * Tiny, decoupled event bus so library panels (Components, Sections, Visual
 * Editor) can drop a prompt into `EditorChat` without importing it.
 *
 * Panels call `dispatchChatPrompt({ prompt, source })` and the chat pane
 * listens via `subscribeChatPrompt(handler)` on mount. Using a CustomEvent on
 * `window` keeps the contract flat and easy to trace in DevTools.
 */
import { useEffect } from "react"

const EVENT_NAME = "nexium:editor:insert-prompt"

export type ChatPromptEventDetail = {
  prompt: string
  /** Free-form source tag for analytics / debugging. */
  source?: string
  /** When true, the chat pane should auto-submit rather than just populating the textarea. */
  autoSubmit?: boolean
}

export function dispatchChatPrompt(detail: ChatPromptEventDetail): void {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent<ChatPromptEventDetail>(EVENT_NAME, { detail }))
}

export function subscribeChatPrompt(
  handler: (detail: ChatPromptEventDetail) => void,
): () => void {
  if (typeof window === "undefined") return () => {}
  const listener = (ev: Event) => {
    const custom = ev as CustomEvent<ChatPromptEventDetail>
    if (custom?.detail?.prompt) handler(custom.detail)
  }
  window.addEventListener(EVENT_NAME, listener)
  return () => window.removeEventListener(EVENT_NAME, listener)
}

export function useChatPromptSubscription(
  handler: (detail: ChatPromptEventDetail) => void,
): void {
  useEffect(() => subscribeChatPrompt(handler), [handler])
}
