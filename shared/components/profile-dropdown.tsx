"use client"

import Link from "next/link"
import { useSession } from "next-auth/react"
import {
  LayoutDashboard,
  FolderOpen,
  Settings,
  LogOut,
  KeyRound,
  User,
} from "lucide-react"

import { routes } from "@/config/routes"
import { useAuth } from "@/shared/hooks/use-auth"
import { UserAvatar } from "@/shared/components/user-avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/shared/components/ui/dropdown-menu"

export function ProfileDropdown() {
  const { data: session } = useSession()
  const { removeUser } = useAuth()

  const name = session?.user?.name ?? "User"
  const email = session?.user?.email ?? ""
  const image = session?.user?.image

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="hidden cursor-pointer items-center rounded-xl border border-border/50 bg-card/70 p-1.5 shadow-sm transition-all hover:border-border hover:bg-card hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:flex"
          title={name}
        >
          <UserAvatar name={name} image={image} size={32} />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-72 rounded-2xl border-border/80 bg-card p-0 shadow-xl"
      >
        <div className="flex items-center gap-3 border-b border-border/60 px-4 py-4">
          <UserAvatar name={name} image={image} size={36} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">
              {name}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {email}
            </p>
          </div>
        </div>

        <DropdownMenuGroup className="p-1.5">
          <DropdownMenuLabel className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
            Workspace
          </DropdownMenuLabel>
          <DropdownMenuItem asChild className="cursor-pointer gap-3 rounded-lg px-2.5 py-2">
            <Link href={routes.platform.dashboard}>
              <LayoutDashboard className="h-4 w-4 text-muted-foreground" />
              <span>Dashboard</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="cursor-pointer gap-3 rounded-lg px-2.5 py-2">
            <Link href={routes.platform.projects}>
              <FolderOpen className="h-4 w-4 text-muted-foreground" />
              <span>Projects</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="mx-2" />

        <DropdownMenuGroup className="p-1.5">
          <DropdownMenuLabel className="px-2 py-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground/80">
            Account
          </DropdownMenuLabel>
          <DropdownMenuItem asChild className="cursor-pointer gap-3 rounded-lg px-2.5 py-2">
            <Link href={`${routes.platform.settings}?tab=profile`}>
              <User className="h-4 w-4 text-muted-foreground" />
              <span>Profile</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="cursor-pointer gap-3 rounded-lg px-2.5 py-2">
            <Link href={routes.platform.settings}>
              <Settings className="h-4 w-4 text-muted-foreground" />
              <span>Settings</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className="cursor-pointer gap-3 rounded-lg px-2.5 py-2">
            <Link href={routes.auth.forgotPassword}>
              <KeyRound className="h-4 w-4 text-muted-foreground" />
              <span>Reset Password</span>
            </Link>
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="mx-2" />

        <div className="p-1.5">
          <DropdownMenuItem
            onClick={() => void removeUser()}
            variant="destructive"
            className="cursor-pointer gap-3 rounded-lg px-2.5 py-2"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
