"use client"

import { createContext, useContext, useMemo, type ReactNode } from "react"

/**
 * Viewer identity for project-editor chat bubbles (persisted user messages).
 * Supplied from the authenticated session so profile / OAuth photos match the
 * rest of the workspace shell.
 */
export type EditorChatViewer = {
  displayName: string
  image: string | null | undefined
}

const EditorChatViewerContext = createContext<EditorChatViewer | null>(null)

export function EditorChatViewerProvider({
  children,
  displayName,
  image,
}: {
  children: ReactNode
  displayName: string
  image: string | null | undefined
}) {
  const value = useMemo(
    () => ({ displayName, image }),
    [displayName, image],
  )

  return (
    <EditorChatViewerContext.Provider value={value}>
      {children}
    </EditorChatViewerContext.Provider>
  )
}

export function useEditorChatViewer(): EditorChatViewer {
  const ctx = useContext(EditorChatViewerContext)
  if (!ctx) {
    throw new Error(
      "useEditorChatViewer must be used within <EditorChatViewerProvider>",
    )
  }
  return ctx
}
