"use client"

import { signIn } from "next-auth/react"

import { Button } from "@/shared/components/ui/button"

import { GitHubMarkIcon } from "./github-mark-icon"
import { GoogleOAuthIcon } from "./google-oauth-icon"

export type OAuthSignInButtonsProps = {
  callbackUrl: string
  showEmail: boolean
  showGoogle: boolean
  showGitHub: boolean
  /** When true, stack vertically full-width (single provider). When both, two-column grid. */
  preferGridWhenBoth?: boolean
}

/**
 * OAuth entry points for Auth.js — provider ids match `auth.ts` (`google`, `github`).
 * Visibility follows server env (`getAuthEnvFlags` → login page).
 */
export function OAuthSignInButtons({
  callbackUrl,
  showEmail,
  showGoogle,
  showGitHub,
  preferGridWhenBoth = true,
}: OAuthSignInButtonsProps) {
  if (!showGoogle && !showGitHub) return null

  const both = showGoogle && showGitHub
  const layoutClass = both && preferGridWhenBoth ? "grid grid-cols-2 gap-3" : "flex flex-col gap-3"

  const googleVariant = showEmail ? "outline" : "default"
  const githubVariant = showEmail || showGoogle ? "outline" : "default"

  return (
    <div className={layoutClass}>
      {showGoogle ? (
        <Button
          type="button"
          variant={googleVariant}
          className="w-full gap-2"
          onClick={() => signIn("google", { callbackUrl })}
        >
          <GoogleOAuthIcon className="shrink-0 text-muted-foreground" />
          {both ? "Google" : "Continue with Google"}
        </Button>
      ) : null}
      {showGitHub ? (
        <Button
          type="button"
          variant={githubVariant}
          className="w-full gap-2"
          onClick={() => signIn("github", { callbackUrl })}
        >
          <GitHubMarkIcon className="h-4 w-4 shrink-0" />
          {both ? "GitHub" : "Continue with GitHub"}
        </Button>
      ) : null}
    </div>
  )
}
