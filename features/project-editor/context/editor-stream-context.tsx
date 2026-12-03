"use client"

/**
 * Shared stream context for a single project editor.
 *
 * Hoists `useAiStream()` from `EditorChat` to `ProjectEditor` so the chat
 * pane, the preview pane, and any other editor surface can subscribe to the
 * same SSE connection without prop-drilling.
 *
 * Layers (subscribe to the smallest slice you need):
 *   - `useEditorStreamActions()` — stable `{ send, cancel, reset }` (identity
 *     stable across token flushes).
 *   - `useEditorStreamMeta()` — tools, status, healing, liveUrl, error,
 *     `streaming` (omits `text`).
 *   - `useEditorStreamText()` — `{ text }` only; updates on batched token flushes.
 *   - `useEditorStream()` — full `{ state, send, cancel, reset }` for legacy /
 *     diagnostics.
 *
 * The provider is intentionally local to a project (mounted inside
 * `ProjectEditor`) so navigating between projects gets a fresh stream.
 */
import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
} from "react"

import {
  useAiStream,
  type AiStreamMetaState,
  type AiStreamState,
} from "../lib/use-ai-stream"

type AiStreamApi = ReturnType<typeof useAiStream>

export type EditorStreamActions = Pick<
  AiStreamApi,
  "send" | "cancel" | "reset"
>

const EditorStreamApiContext = createContext<AiStreamApi | null>(null)
const EditorStreamMetaContext = createContext<AiStreamMetaState | null>(null)
const EditorStreamTextContext = createContext<{ text: string } | null>(null)
const EditorStreamActionsContext = createContext<EditorStreamActions | null>(
  null,
)

export function EditorStreamProvider({ children }: { children: ReactNode }) {
  const api = useAiStream()

  const meta: AiStreamMetaState = useMemo(
    () => ({
      streaming: api.state.streaming,
      toolCalls: api.state.toolCalls,
      statusMessage: api.state.statusMessage,
      healing: api.state.healing,
      liveUrl: api.state.liveUrl,
      previewUrl: api.state.previewUrl,
      error: api.state.error,
      builderMode: api.state.builderMode,
      aiQuestions: api.state.aiQuestions,
      builderPlan: api.state.builderPlan,
    }),
    [
      api.state.streaming,
      api.state.toolCalls,
      api.state.statusMessage,
      api.state.healing,
      api.state.liveUrl,
      api.state.previewUrl,
      api.state.error,
      api.state.builderMode,
      api.state.aiQuestions,
      api.state.builderPlan,
    ],
  )

  const textSlice = useMemo(
    () => ({ text: api.state.text }),
    [api.state.text],
  )

  const actions: EditorStreamActions = useMemo(
    () => ({
      send: api.send,
      cancel: api.cancel,
      reset: api.reset,
    }),
    [api.send, api.cancel, api.reset],
  )

  return (
    <EditorStreamApiContext.Provider value={api}>
      <EditorStreamMetaContext.Provider value={meta}>
        <EditorStreamTextContext.Provider value={textSlice}>
          <EditorStreamActionsContext.Provider value={actions}>
            {children}
          </EditorStreamActionsContext.Provider>
        </EditorStreamTextContext.Provider>
      </EditorStreamMetaContext.Provider>
    </EditorStreamApiContext.Provider>
  )
}

export function useEditorStream(): AiStreamApi {
  const ctx = useContext(EditorStreamApiContext)
  if (!ctx) {
    throw new Error(
      "useEditorStream must be used inside <EditorStreamProvider>",
    )
  }
  return ctx
}

/**
 * Preview / shell: stream signals **without** high-frequency `text` updates.
 */
export function useEditorStreamMeta(): AiStreamMetaState {
  const ctx = useContext(EditorStreamMetaContext)
  if (!ctx) {
    throw new Error(
      "useEditorStreamMeta must be used inside <EditorStreamProvider>",
    )
  }
  return ctx
}

/**
 * Streaming assistant body only — subscribe here for token display / scroll
 * tied to `text`, not for preview chrome.
 */
export function useEditorStreamText(): { text: string } {
  const ctx = useContext(EditorStreamTextContext)
  if (!ctx) {
    throw new Error(
      "useEditorStreamText must be used inside <EditorStreamProvider>",
    )
  }
  return ctx
}

/** Imperative API — stable across `text` updates (same callback identities from `useAiStream`). */
export function useEditorStreamActions(): EditorStreamActions {
  const ctx = useContext(EditorStreamActionsContext)
  if (!ctx) {
    throw new Error(
      "useEditorStreamActions must be used inside <EditorStreamProvider>",
    )
  }
  return ctx
}

/** Read-only full state (includes `text`) — re-renders on every batched flush. */
export function useEditorStreamState(): AiStreamState {
  return useEditorStream().state
}
