/**
 * Canonical ids of sidebar items + helpers that describe which panes the
 * editor should mount for a given active item.
 *
 * Keeping this logic in one file means `ProjectEditor` stays declarative:
 * `getPanelLayout(activeItem)` drives what is rendered, what edit mode the
 * preview is in, and whether chat is visible.
 */
export const SIDEBAR_ITEM_IDS = [
  "ai-editor",
  "visual-editor",
  "pages",
  "components",
  "assets",
  "users-auth",
  "commerce",
  "sections",
  "domains",
  "settings",
] as const

export type SidebarItemId = (typeof SIDEBAR_ITEM_IDS)[number]

export function isSidebarItemId(v: string): v is SidebarItemId {
  return (SIDEBAR_ITEM_IDS as readonly string[]).includes(v)
}

export type PanelLayout = {
  /** `true` when the auxiliary panel column is mounted next to the sidebar. */
  showPanelColumn: boolean
  /** `true` when the chat pane should render. */
  showChat: boolean
  /** `true` when the preview pane should render. */
  showPreview: boolean
  /** When true, the preview runs in the visual-editor edit mode (badge + overlay). */
  previewEditMode: boolean
}

export function getPanelLayout(activeItem: SidebarItemId): PanelLayout {
  switch (activeItem) {
    case "ai-editor":
      return {
        showPanelColumn: false,
        showChat: true,
        showPreview: true,
        previewEditMode: false,
      }
    case "visual-editor":
      return {
        showPanelColumn: true,
        /** Chat must stay mounted so `dispatchChatPrompt` from the visual panel is received. */
        showChat: true,
        showPreview: true,
        previewEditMode: true,
      }
    default:
      return {
        showPanelColumn: true,
        showChat: true,
        showPreview: true,
        previewEditMode: false,
      }
  }
}
