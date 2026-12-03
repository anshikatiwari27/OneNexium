"use client"

import { CheckCircle2, Circle } from "lucide-react"

export type PasswordCriterion = { label: string; isMet: boolean }
export type PasswordStrength = "Weak" | "Medium" | "Strong"

export function getPasswordCriteria(password: string): PasswordCriterion[] {
  return [
    { label: "At least 8 characters", isMet: password.length >= 8 },
    { label: "One uppercase letter", isMet: /[A-Z]/.test(password) },
    { label: "One lowercase letter", isMet: /[a-z]/.test(password) },
    { label: "One number", isMet: /[0-9]/.test(password) },
    {
      label: "One special character (!@#$%)",
      isMet: /[^A-Za-z0-9]/.test(password),
    },
  ]
}

export function checkStrength(password: string): PasswordStrength {
  let score = 0

  if (password.length >= 8) score++
  if (password.length >= 12) score++
  if (/[A-Z]/.test(password)) score++
  if (/[a-z]/.test(password)) score++
  if (/[0-9]/.test(password)) score++
  if (/[^A-Za-z0-9]/.test(password)) score++

  if (score <= 2) return "Weak"
  if (score <= 4) return "Medium"
  return "Strong"
}

export function generatePassword(length = 16): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+[]{}<>?"

  const cryptoApi = globalThis.crypto
  if (!cryptoApi) {
    throw new Error("Secure random generator is unavailable in this environment.")
  }

  const array = new Uint32Array(length)
  cryptoApi.getRandomValues(array)

  return Array.from(array)
    .map((x) => chars[x % chars.length])
    .join("")
}

export function PasswordStrengthCriteria({ password }: { password: string }) {
  const criteria = getPasswordCriteria(password)
  const strength = checkStrength(password)
  const strengthTone =
    strength === "Strong"
      ? "text-emerald-600 dark:text-emerald-500"
      : strength === "Medium"
        ? "text-amber-600 dark:text-amber-500"
        : "text-rose-600 dark:text-rose-500"

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/40 p-3">
      <p className="mb-0.5 text-xs font-medium text-muted-foreground">
        Password must contain:
      </p>
      <p className="text-xs">
        Strength: <span className={strengthTone}>{strength}</span>
      </p>
      {criteria.map((item) => (
        <div key={item.label} className="flex items-center gap-2 text-xs">
          {item.isMet ? (
            <CheckCircle2
              className="size-4 shrink-0 text-emerald-600 dark:text-emerald-500"
              aria-hidden
            />
          ) : (
            <Circle
              className="size-4 shrink-0 text-muted-foreground/40"
              aria-hidden
            />
          )}
          <span
            className={
              item.isMet ? "text-foreground" : "text-muted-foreground"
            }
          >
            {item.label}
          </span>
        </div>
      ))}
    </div>
  )
}
