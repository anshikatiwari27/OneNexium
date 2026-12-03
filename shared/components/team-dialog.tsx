"use client"

import { useState, useEffect, useCallback } from "react"
import { toast } from "sonner"
import { motion } from "motion/react"
import {
  X,
  UserPlus,
  Crown,
  Pencil,
  Eye,
  MoreHorizontal,
  Trash2,
  ChevronDown,
  Mail,
  Users,
  Copy,
  Check,
} from "lucide-react"
import { Skeleton } from "@/shared/components/ui/skeleton"
import {
  cancelTeamInviteAction,
  inviteByEmailAction,
  listPendingInvitesAction,
  listTeamAction,
  removeTeamMemberAction,
  updateTeamMemberRoleAction,
} from "@/features/workspace/actions/workspace-actions"
import type { PendingInviteDTO, TeamListResult } from "@/server/workspace/team"

type TeamRole = "owner" | "editor" | "viewer"

const ROLE_CONFIG: Record<
  TeamRole,
  { label: string; icon: typeof Crown; color: string; bgColor: string; borderColor: string }
> = {
  owner: {
    label: "Owner",
    icon: Crown,
    color: "text-foreground",
    bgColor: "bg-foreground/10",
    borderColor: "border-foreground/15",
  },
  editor: {
    label: "Editor",
    icon: Pencil,
    color: "text-foreground/70",
    bgColor: "bg-foreground/5",
    borderColor: "border-foreground/10",
  },
  viewer: {
    label: "Viewer",
    icon: Eye,
    color: "text-muted-foreground",
    bgColor: "bg-muted",
    borderColor: "border-border",
  },
}

function RoleBadge({ role }: { role: TeamRole }) {
  const config = ROLE_CONFIG[role]
  const Icon = config.icon

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${config.bgColor} ${config.color} ${config.borderColor}`}
    >
      <Icon className="h-3 w-3" />
      {config.label}
    </span>
  )
}

function AvatarCircle({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2)

  const sizeClass = size === "sm" ? "h-7 w-7 text-[10px]" : "h-9 w-9 text-xs"

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-foreground font-bold text-background`}
    >
      {initials || "U"}
    </div>
  )
}

/** Invoked when an owner changes a collaborator’s role between editor and viewer. */
type ChangeMemberRoleFn = (_role: "editor" | "viewer") => void

function MemberRow({
  name,
  email,
  role,
  isOwner,
  canManage,
  onChangeRole,
  onRemove,
}: {
  name: string
  email: string
  role: TeamRole
  isOwner: boolean
  canManage: boolean
  onChangeRole?: ChangeMemberRoleFn
  onRemove?: () => void
}) {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/30">
      <AvatarCircle name={name} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        <p className="truncate text-xs text-muted-foreground">{email}</p>
      </div>
      <RoleBadge role={role} />

      {canManage && !isOwner && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-opacity hover:bg-accent hover:text-foreground group-hover:opacity-100"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {menuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 top-8 z-50 w-44 rounded-xl border border-border bg-popover py-1 shadow-lg">
                {role !== "editor" && onChangeRole && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeRole("editor")
                      setMenuOpen(false)
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-foreground/70 transition-colors hover:bg-accent"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Make Editor
                  </button>
                )}
                {role !== "viewer" && onChangeRole && (
                  <button
                    type="button"
                    onClick={() => {
                      onChangeRole("viewer")
                      setMenuOpen(false)
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-foreground/70 transition-colors hover:bg-accent"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Make Viewer
                  </button>
                )}
                {onRemove && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemove()
                      setMenuOpen(false)
                    }}
                    className="flex w-full cursor-pointer items-center gap-2.5 px-3 py-2 text-sm text-destructive transition-colors hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function InviteRow({
  email,
  role,
  canCancel,
  onCancel,
}: {
  email: string
  role: "editor" | "viewer"
  canCancel: boolean
  onCancel: () => void
}) {
  return (
    <div className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-accent/30">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/20 bg-foreground/10">
        <Mail className="h-4 w-4 text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{email}</p>
        <p className="text-xs text-muted-foreground">Pending invite</p>
      </div>
      <RoleBadge role={role} />
      {canCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/10 hover:text-destructive group-hover:opacity-100"
          title="Cancel invite"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

export default function TeamDialog({
  projectId,
  projectName,
  onClose,
}: {
  projectId: string
  projectName: string
  onClose: () => void
}) {
  const [inviteEmail, setInviteEmail] = useState("")
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("editor")
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [copied, setCopied] = useState(false)
  const [teamData, setTeamData] = useState<TeamListResult | null>(null)
  const [pendingInvites, setPendingInvites] = useState<PendingInviteDTO[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    const [t, p] = await Promise.all([
      listTeamAction(projectId),
      listPendingInvitesAction(projectId),
    ])
    if (t.ok) setTeamData(t.data)
    else toast.error(t.error)
    if (p.ok) setPendingInvites(p.data)
    else toast.error(p.error)
    setLoading(false)
  }, [projectId])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const canManage =
    teamData?.isOwner ||
    teamData?.currentUserRole === "owner" ||
    teamData?.currentUserRole === "editor"

  const handleInvite = async () => {
    if (!inviteEmail.trim()) return

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    if (!emailRegex.test(inviteEmail.trim())) {
      toast.error("Please enter a valid email address")
      return
    }

    setIsSending(true)
    try {
      const r = await inviteByEmailAction({
        projectId,
        email: inviteEmail.trim(),
        role: inviteRole,
      })
      if (!r.ok) {
        toast.error(r.error)
        return
      }
      toast.success(`Invite sent to ${inviteEmail.trim()}`)
      setInviteEmail("")
      await refresh()
    } finally {
      setIsSending(false)
    }
  }

  const handleRemove = async (memberRowId: string) => {
    const r = await removeTeamMemberAction({ projectId, memberRowId })
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    toast.success("Member removed")
    await refresh()
  }

  const handleRoleChange = async (memberRowId: string, role: "editor" | "viewer") => {
    const r = await updateTeamMemberRoleAction({ memberRowId, role })
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    toast.success("Role updated")
    await refresh()
  }

  const handleCancelInvite = async (inviteId: string) => {
    const r = await cancelTeamInviteAction(inviteId)
    if (!r.ok) {
      toast.error(r.error)
      return
    }
    toast.success("Invite cancelled")
    await refresh()
  }

  const handleCopyLink = () => {
    const url = `${window.location.origin}/project/${projectId}`
    void navigator.clipboard.writeText(url)
    setCopied(true)
    toast.success("Link copied to clipboard")
    window.setTimeout(() => setCopied(false), 2000)
  }

  const totalMembers = 1 + (teamData?.members.length ?? 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.2 }}
        className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-border bg-background shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 pb-4 pt-6 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-foreground/10 bg-foreground/5">
              <Users className="h-5 w-5 text-foreground" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-foreground">
                Share &apos;{projectName}&apos;
              </h2>
              <p className="text-xs text-muted-foreground">
                {totalMembers} member{totalMembers !== 1 ? "s" : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canManage && (
          <div className="px-4 pb-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[180px] flex-1">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleInvite()
                  }}
                  placeholder="Invite by email..."
                  className="w-full rounded-xl border border-border bg-card py-2.5 pl-10 pr-3 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/50 focus:border-foreground/30"
                />
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
                  className="flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
                >
                  {inviteRole === "editor" ? "Editor" : "Viewer"}
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </button>
                {roleDropdownOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setRoleDropdownOpen(false)}
                    />
                    <div className="absolute right-0 top-11 z-50 w-36 rounded-xl border border-border bg-popover py-1 shadow-lg">
                      <button
                        type="button"
                        onClick={() => {
                          setInviteRole("editor")
                          setRoleDropdownOpen(false)
                        }}
                        className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-sm transition-colors ${inviteRole === "editor" ? "bg-accent text-foreground" : "text-foreground/70 hover:bg-accent"}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Editor
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInviteRole("viewer")
                          setRoleDropdownOpen(false)
                        }}
                        className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-sm transition-colors ${inviteRole === "viewer" ? "bg-accent text-foreground" : "text-foreground/70 hover:bg-accent"}`}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Viewer
                      </button>
                    </div>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleInvite()}
                disabled={isSending || !inviteEmail.trim()}
                className="flex h-10 cursor-pointer items-center gap-1.5 rounded-xl bg-foreground px-4 text-sm font-semibold text-background transition-all hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <UserPlus className="h-4 w-4" />
                Invite
              </button>
            </div>
          </div>
        )}

        <div className="max-h-72 overflow-y-auto border-t border-border">
          {loading || !teamData ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-4">
                  <Skeleton className="h-9 w-9 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-28" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                  <Skeleton className="h-5 w-14 rounded-full" />
                </div>
              ))}
            </div>
          ) : (
            <>
              {teamData.owner && (
                <MemberRow
                  name={teamData.owner.name}
                  email={teamData.owner.email}
                  role="owner"
                  isOwner={true}
                  canManage={false}
                />
              )}

              {teamData.members.map((member) => (
                <MemberRow
                  key={member._id}
                  name={member.name}
                  email={member.email}
                  role={member.role}
                  isOwner={false}
                  canManage={!!canManage}
                  onChangeRole={(role) => void handleRoleChange(member._id, role)}
                  onRemove={() => void handleRemove(member._id)}
                />
              ))}

              {pendingInvites.length > 0 && (
                <>
                  <div className="px-4 pb-1 pt-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Pending Invites
                    </p>
                  </div>
                  {pendingInvites.map((invite) => (
                    <InviteRow
                      key={invite._id}
                      email={invite.email}
                      role={invite.role}
                      canCancel={!!canManage}
                      onCancel={() => void handleCancelInvite(invite._id)}
                    />
                  ))}
                </>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={handleCopyLink}
            className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-foreground" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
            {copied ? "Copied!" : "Copy link"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-8 cursor-pointer rounded-lg px-4 text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Done
          </button>
        </div>
      </motion.div>
    </div>
  )
}
