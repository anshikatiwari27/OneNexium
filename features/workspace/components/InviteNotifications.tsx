"use client"

import { toast } from "sonner"
import { motion, AnimatePresence } from "motion/react"
import { Mail, Check, X } from "lucide-react"
import { useRouter } from "next/navigation"

import { useAcceptInvite, useDeclineInvite, useMyInvites } from "@/features/workspace/store"

export default function InviteNotifications() {
  const invites = useMyInvites()
  const acceptInvite = useAcceptInvite()
  const declineInvite = useDeclineInvite()
  const router = useRouter()

  if (!invites || invites.length === 0) return null

  const handleAccept = async (inviteId: string, projectId: string) => {
    try {
      await acceptInvite(inviteId)
      toast.success("Invite accepted! You now have access to this project.")
      router.push(`/project/${projectId}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to accept invite")
    }
  }

  const handleDecline = async (inviteId: string) => {
    try {
      await declineInvite(inviteId)
      toast.success("Invite declined")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to decline invite")
    }
  }

  return (
    <motion.div
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      className="mb-10"
    >
      <h3 className="mb-4 flex flex-wrap items-center gap-2 text-sm font-semibold text-foreground">
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--nx-nav-pill-bg)] ring-1 ring-[var(--nx-nav-active-border)]">
          <Mail className="h-4 w-4 text-[var(--nx-violet)]" />
        </span>
        Team invites
        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-foreground px-2 text-[10px] font-bold text-background">
          {invites.length}
        </span>
      </h3>
      <div className="space-y-3">
        <AnimatePresence>
          {invites.map((invite, i) => (
            <motion.div
              key={invite._id}
              initial={false}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 12, height: 0 }}
              transition={{ delay: i * 0.04 }}
              className="rounded-2xl border border-border/70 bg-card p-4 shadow-[var(--nx-card-shadow)] transition-shadow hover:shadow-[var(--nx-card-shadow-hover)]"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--nx-nav-active-border)] bg-[var(--nx-nav-pill-bg)]">
                  <Mail className="h-5 w-5 text-[var(--nx-violet)]" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">
                    {invite.inviterName} invited you to{" "}
                    <span className="font-semibold">{invite.projectName}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Role:{" "}
                    <span className="font-medium capitalize">{invite.role}</span>
                  </p>
                </div>
              </div>
              <div className="ml-[52px] mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleAccept(invite._id, invite.projectId)}
                  className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl bg-foreground px-4 text-xs font-semibold text-background shadow-sm transition-all hover:shadow-[var(--nx-shadow-primary-hover)]"
                >
                  <Check className="h-3.5 w-3.5" />
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => void handleDecline(invite._id)}
                  className="flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-border/80 bg-card/50 px-4 text-xs font-semibold text-muted-foreground transition-colors hover:border-border hover:bg-muted/50 hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                  Decline
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  )
}
