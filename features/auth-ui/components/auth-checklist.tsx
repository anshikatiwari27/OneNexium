"use client"

import { Check } from "lucide-react"

type AuthChecklistProps = {
  items: readonly string[]
}

/**
 * Bulleted reassurance list (signup) — tokens and spacing match the rest of auth-ui.
 */
export function AuthChecklist({ items }: AuthChecklistProps) {
  return (
    <ul className="mt-6 space-y-2.5" role="list">
      {items.map((item) => (
        <li
          key={item}
          className="flex items-center gap-2.5 text-sm text-muted-foreground"
        >
          <span
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-muted/60"
            aria-hidden
          >
            <Check className="h-2.5 w-2.5 text-muted-foreground" />
          </span>
          {item}
        </li>
      ))}
    </ul>
  )
}
