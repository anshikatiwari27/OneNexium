"use client";

import { useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  Users,
  Send,
  Inbox,
  Mail,
  UserMinus,
  Shield,
  Loader2,
  Ban,
  ChevronRight,
} from "lucide-react";

import { routes } from "@/config/routes";
import {
  cancelTeamInviteAction,
  inviteByEmailAction,
  removeTeamMemberAction,
  updateTeamMemberRoleAction,
} from "@/features/workspace/actions/workspace-actions";
import {
  invalidateWorkspaceTeamQueries,
  useAcceptInvite,
  useDeclineInvite,
  useInviteEligibleWorkspaceProjects,
  useMyInvites,
  useOutgoingTeamInvites,
  useTeamManagementBundle,
} from "@/features/workspace/store";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/shared/components/ui/select";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { SettingsSectionCard } from "./settings-section-card";

function formatInvitedAt(iso: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

type TeamInvitationsPanelProps = {
  /** When false, team / outgoing / roster queries stay disabled (other settings tabs). */
  tabActive: boolean;
};

export function TeamInvitationsPanel({ tabActive }: TeamInvitationsPanelProps) {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const myUserId = session?.user?.id ?? "";

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"editor" | "viewer">("viewer");
  const [inviteProject, setInviteProject] = useState<string>("");
  const [sending, setSending] = useState(false);

  const [manageProjectId, setManageProjectId] = useState<string>("");
  const [cancelOutgoingId, setCancelOutgoingId] = useState<string | null>(null);
  const [removeMember, setRemoveMember] = useState<{
    rowId: string;
    label: string;
    projectId: string;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [roleUpdatingId, setRoleUpdatingId] = useState<string | null>(null);

  const acceptTeamInvite = useAcceptInvite();
  const declineTeamInvite = useDeclineInvite();

  const myInvites = useMyInvites({ enabled: tabActive });
  const outgoingQ = useOutgoingTeamInvites({ enabled: tabActive });
  const bundleQ = useTeamManagementBundle(manageProjectId || null, {
    enabled: tabActive && Boolean(manageProjectId),
  });

  const {
    projects: projectsFromStore,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInviteEligibleWorkspaceProjects({ enabled: tabActive });
  const projects = projectsFromStore ?? [];

  const handleSendInvite = async () => {
    if (!inviteEmail.trim()) {
      toast.error("Please enter an email address");
      return;
    }
    if (!inviteProject || inviteProject === "none") {
      toast.error("Please select a project");
      return;
    }
    setSending(true);
    try {
      const r = await inviteByEmailAction({
        projectId: inviteProject,
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      await invalidateWorkspaceTeamQueries(qc, { projectId: inviteProject });
      toast.success(`Invite sent to ${inviteEmail.trim()}`);
      setInviteEmail("");
      setInviteRole("viewer");
      setInviteProject("");
    } finally {
      setSending(false);
    }
  };

  const handleCancelOutgoing = async (inviteId: string, projectId: string) => {
    setCancelOutgoingId(inviteId);
    try {
      const r = await cancelTeamInviteAction(inviteId);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Invite cancelled");
      await invalidateWorkspaceTeamQueries(qc, { projectId });
    } finally {
      setCancelOutgoingId(null);
    }
  };

  const handleRoleChange = async (memberRowId: string, role: "editor" | "viewer") => {
    if (!manageProjectId) return;
    setRoleUpdatingId(memberRowId);
    try {
      const r = await updateTeamMemberRoleAction({ memberRowId, role });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Role updated");
      await invalidateWorkspaceTeamQueries(qc, { projectId: manageProjectId });
    } finally {
      setRoleUpdatingId(null);
    }
  };

  const confirmRemoveMember = async () => {
    if (!removeMember) return;
    setRemoving(true);
    try {
      const r = await removeTeamMemberAction({
        projectId: removeMember.projectId,
        memberRowId: removeMember.rowId,
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Removed from project");
      setRemoveMember(null);
      await invalidateWorkspaceTeamQueries(qc, { projectId: removeMember.projectId });
    } finally {
      setRemoving(false);
    }
  };

  const handleAcceptIncoming = async (inviteId: string) => {
    try {
      await acceptTeamInvite(inviteId);
      toast.success("You joined the project");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not accept invite");
    }
  };

  const handleDeclineIncoming = async (inviteId: string) => {
    try {
      await declineTeamInvite(inviteId);
      toast.success("Invite declined");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not decline");
    }
  };

  const handleCancelPendingOnProject = async (inviteId: string) => {
    if (!manageProjectId) return;
    setCancelOutgoingId(inviteId);
    try {
      const r = await cancelTeamInviteAction(inviteId);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Invite cancelled");
      await invalidateWorkspaceTeamQueries(qc, { projectId: manageProjectId });
    } finally {
      setCancelOutgoingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <SettingsSectionCard icon={Inbox} title="Invitations for you">
        {myInvites === undefined ? (
          <Skeleton className="h-24 w-full rounded-xl" />
        ) : myInvites.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No pending invitations. When someone invites your workspace email, they will appear
            here.
          </p>
        ) : (
          <ul className="space-y-3">
            {myInvites.map((inv) => (
              <li
                key={inv._id}
                className="flex flex-col gap-3 rounded-xl border border-border/60 bg-muted/15 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">{inv.projectName}</p>
                  <p className="text-xs text-muted-foreground">
                    From {inv.inviterName} · Role:{" "}
                    <span className="font-medium text-foreground">{inv.role}</span>
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="rounded-xl"
                    onClick={() => void handleAcceptIncoming(inv._id)}
                  >
                    Accept
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="rounded-xl"
                    onClick={() => void handleDeclineIncoming(inv._id)}
                  >
                    Decline
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </SettingsSectionCard>

      <SettingsSectionCard icon={Mail} title="Pending invites you manage">
        {outgoingQ.isPending ? (
          <Skeleton className="h-28 w-full rounded-xl" />
        ) : outgoingQ.isError ? (
          <p className="text-sm text-destructive">
            Could not load outgoing invites.{" "}
            <button
              type="button"
              className="font-medium underline underline-offset-2"
              onClick={() => void outgoingQ.refetch()}
            >
              Retry
            </button>
          </p>
        ) : !outgoingQ.data?.length ? (
          <p className="text-sm text-muted-foreground">
            No pending invites on projects you own or edit as an editor. Sent invites show up
            here until they are accepted, declined, or cancelled.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-border/50">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-border/60 bg-muted/30 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2.5">Project</th>
                  <th className="px-3 py-2.5">Email</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Sent</th>
                  <th className="px-3 py-2.5">Invited by</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {outgoingQ.data.map((row) => (
                  <tr key={row._id} className="border-b border-border/40 last:border-0">
                    <td className="px-3 py-2.5 font-medium text-foreground">
                      <Link
                        href={`/project/${row.projectId}`}
                        className="inline-flex items-center gap-1 hover:underline"
                      >
                        {row.projectName}
                        <ChevronRight className="h-3.5 w-3.5 opacity-50" aria-hidden />
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{row.email}</td>
                    <td className="px-3 py-2.5 capitalize">{row.role}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">
                      {formatInvitedAt(row.invitedAt)}
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{row.inviterName}</td>
                    <td className="px-3 py-2.5 text-right">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="rounded-lg text-destructive hover:text-destructive"
                        disabled={cancelOutgoingId === row._id}
                        onClick={() => void handleCancelOutgoing(row._id, row.projectId)}
                      >
                        {cancelOutgoingId === row._id ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <>
                            <Ban className="mr-1 h-3.5 w-3.5" />
                            Cancel
                          </>
                        )}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SettingsSectionCard>

      <SettingsSectionCard icon={Shield} title="Project team">
        <p className="mb-4 text-sm text-muted-foreground">
          View the owner, collaborators, and pending invites for a project you own or edit as an
          editor. Owners can change collaborator roles; editors can invite and cancel invites.
        </p>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="team-manage-project">Project</Label>
            <Select
              {...(manageProjectId ? { value: manageProjectId } : {})}
              onValueChange={(v) => setManageProjectId(v === "__clear__" ? "" : v)}
            >
              <SelectTrigger id="team-manage-project" className="rounded-xl border-border/70">
                <SelectValue placeholder="Select a project" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__clear__" className="text-muted-foreground">
                  Clear selection
                </SelectItem>
                {projects.map((project) => (
                  <SelectItem key={project._id} value={project._id}>
                    {project.name}
                    {project._teamRole === "owner" ? "" : ` · ${project._teamRole}`}
                  </SelectItem>
                ))}
                {projects.length === 0 ? (
                  <SelectItem value="none" disabled>
                    No projects available
                  </SelectItem>
                ) : null}
                {hasNextPage ? (
                  <div className="border-t border-border/60 p-1">
                    <button
                      type="button"
                      className="w-full cursor-pointer rounded-md px-2 py-2 text-left text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                      disabled={isFetchingNextPage}
                      onClick={(e) => {
                        e.preventDefault();
                        fetchNextPage();
                      }}
                    >
                      {isFetchingNextPage ? "Loading…" : "Load more projects"}
                    </button>
                  </div>
                ) : null}
              </SelectContent>
            </Select>
          </div>

          {!manageProjectId ? (
            <p className="text-sm text-muted-foreground">Choose a project to load its roster.</p>
          ) : bundleQ.isPending ? (
            <Skeleton className="h-40 w-full rounded-xl" />
          ) : bundleQ.isError ? (
            <p className="text-sm text-destructive">
              Could not load team.{" "}
              <button
                type="button"
                className="font-medium underline underline-offset-2"
                onClick={() => void bundleQ.refetch()}
              >
                Retry
              </button>
            </p>
          ) : bundleQ.data ? (
            <div className="space-y-5">
              {bundleQ.data.team.owner ? (
                <div className="rounded-xl border border-border/50 bg-muted/15 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Owner
                  </p>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-foreground text-sm font-bold text-background">
                      {bundleQ.data.team.owner.avatarUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- OAuth / S3 URLs
                        <img
                          src={bundleQ.data.team.owner.avatarUrl}
                          alt=""
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        (bundleQ.data.team.owner.name || "O").charAt(0).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-foreground">
                        {bundleQ.data.team.owner.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {bundleQ.data.team.owner.email}
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              {bundleQ.data.team.members.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Members
                  </p>
                  <ul className="space-y-2">
                    {bundleQ.data.team.members.map((m) => {
                      const isSelf = myUserId && m.userId === myUserId;
                      const canEditRole =
                        bundleQ.data!.team.isOwner && !isSelf && m.userId !== bundleQ.data!.team.owner?._id;
                      const canRemoveAsOwner =
                        bundleQ.data!.team.isOwner && !isSelf && m.userId !== bundleQ.data!.team.owner?._id;
                      const canLeave = !bundleQ.data!.team.isOwner && isSelf;

                      return (
                        <li
                          key={m._id}
                          className="flex flex-col gap-3 rounded-xl border border-border/50 bg-card/40 p-3 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-xs font-bold">
                              {m.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={m.avatarUrl}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                (m.name || "M").charAt(0).toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-foreground">{m.name}</p>
                              <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                            {canEditRole ? (
                              <Select
                                value={m.role}
                                disabled={roleUpdatingId === m._id}
                                onValueChange={(v) =>
                                  void handleRoleChange(m._id, v as "editor" | "viewer")
                                }
                              >
                                <SelectTrigger className="h-9 w-[7.5rem] rounded-lg">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="viewer">Viewer</SelectItem>
                                  <SelectItem value="editor">Editor</SelectItem>
                                </SelectContent>
                              </Select>
                            ) : (
                              <span className="rounded-md border border-border/60 px-2 py-1 text-xs capitalize text-muted-foreground">
                                {m.role}
                              </span>
                            )}
                            {canRemoveAsOwner ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() =>
                                  setRemoveMember({
                                    rowId: m._id,
                                    label: m.name,
                                    projectId: manageProjectId,
                                  })
                                }
                              >
                                <UserMinus className="mr-1 h-3.5 w-3.5" />
                                Remove
                              </Button>
                            ) : null}
                            {canLeave ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-destructive hover:text-destructive"
                                onClick={() =>
                                  setRemoveMember({
                                    rowId: m._id,
                                    label: m.name,
                                    projectId: manageProjectId,
                                  })
                                }
                              >
                                Leave project
                              </Button>
                            ) : null}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No additional members yet.</p>
              )}

              {bundleQ.data.pending.length > 0 ? (
                <div>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Pending invites (this project)
                  </p>
                  <ul className="space-y-2">
                    {bundleQ.data.pending.map((p) => (
                      <li
                        key={p._id}
                        className="flex flex-col gap-2 rounded-xl border border-dashed border-border/70 bg-muted/10 p-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div>
                          <p className="text-sm font-medium text-foreground">{p.email}</p>
                          <p className="text-xs capitalize text-muted-foreground">{p.role}</p>
                        </div>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          className="rounded-xl"
                          disabled={cancelOutgoingId === p._id}
                          onClick={() => void handleCancelPendingOnProject(p._id)}
                        >
                          {cancelOutgoingId === p._id ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                          ) : (
                            "Cancel invite"
                          )}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard icon={Users} title="Invite a team member">
        <p className="mb-4 text-sm text-muted-foreground">
          Invite collaborators to projects you own or edit as an editor. They must use this email
          when they sign up or sign in. We send them an email with a link to open the workspace and
          accept the invite.
        </p>

        <div className="space-y-3">
          <div className="space-y-2">
            <Label htmlFor="invite-email">Email address</Label>
            <Input
              id="invite-email"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@example.com"
              className="rounded-xl border-border/70 focus-visible:ring-[var(--nx-nav-active-bg)]"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Project</Label>
              <Select value={inviteProject} onValueChange={setInviteProject}>
                <SelectTrigger className="rounded-xl border-border/70">
                  <SelectValue placeholder="Select project" />
                </SelectTrigger>
                <SelectContent>
                  {projects.map((project) => (
                    <SelectItem key={project._id} value={project._id}>
                      {project.name}
                      {project._teamRole === "owner" ? "" : ` · ${project._teamRole}`}
                    </SelectItem>
                  ))}
                  {projects.length === 0 ? (
                    <SelectItem value="none" disabled>
                      No projects you can invite from
                    </SelectItem>
                  ) : null}
                  {hasNextPage ? (
                    <div className="border-t border-border/60 p-1">
                      <button
                        type="button"
                        className="w-full cursor-pointer rounded-md px-2 py-2 text-left text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground"
                        disabled={isFetchingNextPage}
                        onClick={(e) => {
                          e.preventDefault();
                          fetchNextPage();
                        }}
                      >
                        {isFetchingNextPage ? "Loading…" : "Load more projects"}
                      </button>
                    </div>
                  ) : null}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Role</Label>
              <Select
                value={inviteRole}
                onValueChange={(v) => setInviteRole(v as "editor" | "viewer")}
              >
                <SelectTrigger className="rounded-xl border-border/70">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="viewer">Viewer</SelectItem>
                  <SelectItem value="editor">Editor</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Button
            onClick={() => void handleSendInvite()}
            disabled={sending || !inviteEmail.trim() || !inviteProject}
            className="w-full cursor-pointer rounded-xl shadow-sm hover:shadow-[var(--nx-shadow-primary-hover)]"
          >
            <Send className="mr-1.5 h-3.5 w-3.5" />
            {sending ? "Sending…" : "Send invite"}
          </Button>
        </div>
      </SettingsSectionCard>

      <Dialog open={Boolean(removeMember)} onOpenChange={(o) => !o && setRemoveMember(null)}>
        <DialogContent className="gap-0 overflow-hidden border-border/80 p-0 sm:max-w-md">
          <DialogHeader className="border-b border-border/60 bg-muted/30 px-6 py-5 text-left">
            <DialogTitle className="font-heading text-xl">Remove from project?</DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              {removeMember
                ? `Remove ${removeMember.label} from this project. They will lose access immediately.`
                : ""}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 border-t border-border/60 bg-muted/20 px-6 py-4 sm:justify-end">
            <Button variant="secondary" className="rounded-xl" onClick={() => setRemoveMember(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              className="rounded-xl"
              disabled={removing}
              onClick={() => void confirmRemoveMember()}
            >
              {removing ? "Removing…" : "Remove"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
