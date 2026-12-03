"use client"

import * as React from "react"
import { Eye, EyeOff, Lock } from "lucide-react"

import { Button } from "@/shared/components/ui/button"
import { Input } from "@/shared/components/ui/input"
import {
  InputGroup,
  InputGroupIcon,
  InputGroupSuffix,
} from "@/shared/components/ui/input-group"
import { cn } from "@/shared/lib/utils"

type PasswordInputProps = Omit<
  React.ComponentProps<typeof Input>,
  "type" | "variant"
> & {
  /**
   * - `ui-kit` — default: pill input group (settings, dense UI).
   * - `auth` — same chrome as marketing auth fields (`authInputClassName`).
   */
  passwordVariant?: "ui-kit" | "auth"
  /**
   * Leading lock icon. Defaults: on for `ui-kit`, off for `auth`
   * (visibility toggle only on the right).
   */
  showLeadingIcon?: boolean
}

const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  (
    {
      className,
      passwordVariant = "ui-kit",
      showLeadingIcon,
      disabled,
      ...props
    },
    ref,
  ) => {
    const [visible, setVisible] = React.useState(false)
    const isAuth = passwordVariant === "auth"
    const leading = showLeadingIcon ?? (passwordVariant === "ui-kit")

    const toggleBtn = (
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className={cn(
          "size-8 shrink-0 rounded-full text-muted-foreground hover:bg-transparent hover:text-foreground",
          isAuth && "size-8",
        )}
        onClick={() => setVisible((v) => !v)}
        tabIndex={-1}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
        disabled={disabled}
      >
        {visible ? (
          <EyeOff aria-hidden className="size-4" />
        ) : (
          <Eye aria-hidden className="size-4" />
        )}
      </Button>
    )

    if (isAuth) {
      return (
        <div
          className={cn(
            "flex h-11 w-full min-w-0 items-stretch overflow-hidden",
            "rounded-xl border border-border bg-muted/40",
            "text-sm text-foreground shadow-none",
            "transition-[color,box-shadow] focus-within:ring-2 focus-within:ring-ring/50",
            className,
          )}
        >
          {leading ? (
            <span className="flex shrink-0 items-center pl-2.5 text-muted-foreground">
              <Lock aria-hidden className="size-[1.125rem] shrink-0" />
            </span>
          ) : null}
          <Input
            ref={ref}
            type={visible ? "text" : "password"}
            variant="embedded"
            disabled={disabled}
            {...props}
            className={cn(
              "h-full min-h-0 min-w-0 flex-1 border-0 bg-transparent py-0 shadow-none",
              "text-sm placeholder:text-muted-foreground/70",
              "outline-none focus-visible:ring-0",
              leading ? "pl-2 pr-0" : "pl-3 pr-0",
            )}
          />
          <span className="flex shrink-0 items-center pr-0.5">{toggleBtn}</span>
        </div>
      )
    }

    return (
      <InputGroup className={className}>
        {leading ? (
          <InputGroupIcon>
            <Lock aria-hidden />
          </InputGroupIcon>
        ) : null}
        <Input
          ref={ref}
          type={visible ? "text" : "password"}
          variant="embedded"
          disabled={disabled}
          {...props}
          className={cn(!leading && "pl-3")}
        />
        <InputGroupSuffix>{toggleBtn}</InputGroupSuffix>
      </InputGroup>
    )
  },
)
PasswordInput.displayName = "PasswordInput"

export { PasswordInput }
