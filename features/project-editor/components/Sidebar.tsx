"use client"

import { useState, useCallback, useEffect } from "react"
import { motion, AnimatePresence } from "motion/react"
import {
  Sparkles,
  Paintbrush,
  FileText,
  Component,
  Image as ImageIcon,
  Users,
  ShoppingCart,
  LayoutList,
  Globe,
  Settings,
  PanelLeftClose,
  PanelLeft,
  X,
} from "lucide-react"
import { BRAND_GRADIENT } from "@/shared/lib/brand"
import type { SidebarItemId } from "@/features/project-editor/lib/panel-layout"

export type SidebarItem = {
  id: SidebarItemId
  label: string
  icon: typeof Sparkles
}

type SidebarSection = {
  title: string
  items: SidebarItem[]
}

const SIDEBAR_SECTIONS: SidebarSection[] = [
  {
    title: "BUILD",
    items: [
      { id: "ai-editor", label: "AI Editor", icon: Sparkles },
      { id: "visual-editor", label: "Visual Editor", icon: Paintbrush },
      { id: "pages", label: "Pages", icon: FileText },
      { id: "components", label: "Components", icon: Component },
      { id: "assets", label: "Assets", icon: ImageIcon },
      { id: "users-auth", label: "Users & Auth", icon: Users },
      { id: "commerce", label: "Commerce", icon: ShoppingCart },
    ],
  },
  {
    title: "STRUCTURE",
    items: [
      { id: "sections", label: "Sections", icon: LayoutList },
    ],
  },
  {
    title: "PUBLISH",
    items: [
      { id: "domains", label: "Domains", icon: Globe },
      { id: "settings", label: "Settings", icon: Settings },
    ],
  },
]

function SidebarContent({
  collapsed,
  activeItem,
  onItemClick,
  onToggle,
}: {
  collapsed: boolean
  activeItem: SidebarItemId
  onItemClick: (id: SidebarItemId) => void
  onToggle: () => void
}) {
  return (
    <div className="flex h-full flex-col">
      <div
        className={`flex h-12 shrink-0 items-center border-b border-white/[0.06] sm:h-14 ${collapsed ? "justify-center px-0" : "justify-between px-4"}`}
      >
        {!collapsed && (
          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/50">
            Navigator
          </span>
        )}
        <button
          type="button"
          onClick={onToggle}
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white/70"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? (
            <PanelLeft className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto overflow-x-hidden py-3">
        {SIDEBAR_SECTIONS.map((section, idx) => (
          <div key={section.title} className={idx > 0 ? "mt-4" : ""}>
            {!collapsed && (
              <div className="mb-1.5 px-4">
                <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/30">
                  {section.title}
                </span>
              </div>
            )}
            {collapsed && idx > 0 && (
              <div className="mx-auto mb-2 h-px w-6 bg-white/[0.06]" />
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const isActive = activeItem === item.id
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onItemClick(item.id)}
                      className={`group relative flex w-full cursor-pointer items-center gap-3 transition-all ${
                        collapsed
                          ? "justify-center px-0 py-2"
                          : "rounded-lg px-4 py-2"
                      } ${
                        isActive
                          ? "text-white"
                          : "text-white/50 hover:bg-white/[0.04] hover:text-white/80"
                      }`}
                    >
                      {isActive && !collapsed && (
                        <motion.div
                          layoutId="sidebar-active-bg"
                          className="absolute inset-x-2 inset-y-0 rounded-lg"
                          style={{ background: "rgba(255,255,255,0.06)" }}
                          transition={{
                            type: "spring",
                            bounce: 0.15,
                            duration: 0.4,
                          }}
                        />
                      )}
                      {isActive && collapsed && (
                        <motion.div
                          layoutId="sidebar-active-bg"
                          className="absolute inset-x-1 inset-y-0 rounded-lg"
                          style={{ background: "rgba(255,255,255,0.06)" }}
                          transition={{
                            type: "spring",
                            bounce: 0.15,
                            duration: 0.4,
                          }}
                        />
                      )}
                      <div className="relative z-[1] flex items-center justify-center">
                        {isActive ? (
                          <div
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-white shadow-sm ring-1 ring-white/15"
                            style={{ background: BRAND_GRADIENT }}
                          >
                            <item.icon className="h-3.5 w-3.5" />
                          </div>
                        ) : (
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg transition-colors group-hover:bg-white/[0.04]">
                            <item.icon className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </div>
                      {!collapsed && (
                        <span className="relative z-[1] truncate text-[13px] font-medium">
                          {item.label}
                        </span>
                      )}

                      {collapsed && (
                        <div className="pointer-events-none absolute left-full top-1/2 z-50 ml-2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1.5 text-[11px] font-medium text-background opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                          {item.label}
                        </div>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </div>
  )
}

/**
 * Controlled by `ProjectEditor` — `activeItem` lives in the parent so panel
 * state, chat, and preview all react to it. `onItemClick` is the only way
 * to change it; this component keeps local state only for the collapsed
 * chrome and the mobile drawer.
 */
export default function Sidebar({
  activeItem,
  onItemClick,
  mobileOpen,
  onMobileOpenChange,
}: {
  activeItem: SidebarItemId
  onItemClick: (id: SidebarItemId) => void
  mobileOpen: boolean
  onMobileOpenChange: (open: boolean) => void
}) {
  const [collapsed, setCollapsed] = useState(false)

  const handleItemClick = useCallback(
    (id: SidebarItemId) => {
      onMobileOpenChange(false)
      onItemClick(id)
    },
    [onItemClick, onMobileOpenChange],
  )

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => !prev)
  }, [])

  useEffect(() => {
    if (!mobileOpen) return
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onMobileOpenChange(false)
    }
    document.addEventListener("keydown", handleEsc)
    return () => document.removeEventListener("keydown", handleEsc)
  }, [mobileOpen, onMobileOpenChange])

  return (
    <>
      {/* Desktop sidebar */}
      <motion.aside
        animate={{ width: collapsed ? 60 : 240 }}
        transition={{ type: "spring", bounce: 0.12, duration: 0.35 }}
        className="relative z-[2] hidden h-full shrink-0 flex-col border-r border-white/[0.06] bg-[#0f0f11] lg:flex"
      >
        <SidebarContent
          collapsed={collapsed}
          activeItem={activeItem}
          onItemClick={handleItemClick}
          onToggle={toggleCollapsed}
        />
      </motion.aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm lg:hidden"
              onClick={() => onMobileOpenChange(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", bounce: 0.1, duration: 0.35 }}
              className="fixed inset-y-0 left-0 z-[80] flex w-[260px] flex-col border-r border-white/[0.06] bg-[#0f0f11] shadow-2xl lg:hidden"
            >
              <div className="absolute right-2 top-3 z-10">
                <button
                  type="button"
                  onClick={() => onMobileOpenChange(false)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/[0.06] hover:text-white/70"
                  aria-label="Close navigation"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <SidebarContent
                collapsed={false}
                activeItem={activeItem}
                onItemClick={handleItemClick}
                onToggle={() => onMobileOpenChange(false)}
              />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
