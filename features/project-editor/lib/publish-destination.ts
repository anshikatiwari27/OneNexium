import type { SidebarItemId } from "@/features/project-editor/lib/panel-layout"

/**
 * Sidebar item opened when the user clicks **Publish** in the editor chrome.
 * Matches the "PUBLISH" group in the sidebar (Domains = connect / verify a live host;
 * see also Settings for project visibility and archive).
 */
export const PUBLISH_FLOW_ENTRY_SIDEBAR_ID: SidebarItemId = "domains"
