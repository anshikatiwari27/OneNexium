"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider } from "next-themes"

/** Persisted preference for `next-themes` (system / light / dark). */
export const THEME_STORAGE_KEY = "onenexium-theme"

type Props = React.ComponentProps<typeof NextThemesProvider>

/**
 * Global color mode: **system** by default (`prefers-color-scheme`), with
 * optional user override stored in `localStorage` under `THEME_STORAGE_KEY`.
 * Tailwind `dark` variant targets `html.dark` (see `app/globals.css`).
 */
export function ThemeProvider({ children, ...props }: Props) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      enableColorScheme
      storageKey={THEME_STORAGE_KEY}
      {...props}
    >
      {children}
    </NextThemesProvider>
  )
}
