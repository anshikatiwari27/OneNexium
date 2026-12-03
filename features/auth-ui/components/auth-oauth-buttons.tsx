"use client"

import { signIn } from "next-auth/react"
import { FaGithub } from "react-icons/fa"
import { FcGoogle } from "react-icons/fc"

import { cn } from "@/shared/lib/utils"

type AuthOAuthButtonsProps = {
  showGoogle?: boolean
  showGitHub?: boolean
  /** Passed to `signIn(..., { callbackUrl })` for OAuth redirects. */
  callbackUrl: string
  className?: string
}

export function AuthOAuthButtons({
  showGoogle = true,
  showGitHub = true,
  callbackUrl,
  className,
}: AuthOAuthButtonsProps) {
  const hasAnyProvider = showGoogle || showGitHub
  if (!hasAnyProvider) return null

  return (
    <div
      className={cn(
        "mx-auto mb-6 flex w-full max-w-sm flex-col gap-3",
        className,
      )}
    >
      {showGoogle ? (
        <button
          type="button"
          onClick={() => signIn("google", { callbackUrl })}
          className="flex w-full items-center justify-center gap-3 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-zinc-800 active:scale-[0.98]"
        >
          <FcGoogle size={20} aria-hidden />
          <span className="whitespace-nowrap">Continue with Google</span>
        </button>
      ) : null}
      {showGitHub ? (
        <button
          type="button"
          onClick={() => signIn("github", { callbackUrl })}
          className="flex w-full items-center justify-center gap-3 whitespace-nowrap rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white transition-all hover:bg-zinc-800 active:scale-[0.98]"
        >
          <FaGithub size={20} aria-hidden />
          <span className="whitespace-nowrap">Continue with GitHub</span>
        </button>
      ) : null}
    </div>
  )
}
