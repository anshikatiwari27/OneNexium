"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  Shield,
  Trash2,
  LogOut,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  ExternalLink,
  Sparkles,
  LifeBuoy,
} from "lucide-react";
import { toast } from "sonner";

import { routes } from "@/config/routes";
import {
  changePasswordAction,
  deleteAccountAction,
} from "@/features/workspace/actions/workspace-actions";
import {
  useAccountDeletionSummary,
  useProfileSettings,
} from "@/features/workspace/store";
import { useAuth } from "@/shared/hooks/use-auth";
import { signOutOnCurrentOrigin } from "@/shared/lib/auth/sign-out-client";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { PasswordInput } from "@/shared/components/ui/password-input";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { SettingsSectionCard } from "./settings-section-card";

const SETTINGS_PROFILE_HREF = `${routes.platform.settings}?tab=profile`;
const SETTINGS_GITHUB_HREF = `${routes.platform.settings}?tab=github`;

type AccountSettingsPanelProps = {
  tabActive: boolean;
};

export function AccountSettingsPanel({ tabActive }: AccountSettingsPanelProps) {
  const { data: session } = useSession();
  const { removeUser } = useAuth();
  const profileQ = useProfileSettings({ enabled: tabActive });

  const [deleting, setDeleting] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const summaryQ = useAccountDeletionSummary({
    enabled: tabActive && deleteOpen,
  });

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  useEffect(() => {
    if (!deleteOpen) {
      setDeleteConfirmText("");
    }
  }, [deleteOpen]);

  const profile = profileQ.data;
  const sessionEmail = session?.user?.email ?? "";

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const r = await deleteAccountAction(deleteConfirmText);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Account deleted");
      await signOutOnCurrentOrigin(routes.marketing.home);
    } catch {
      toast.error("Something went wrong");
    } finally {
      setDeleting(false);
      setDeleteOpen(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setChangingPassword(true);
    try {
      const r = await changePasswordAction({
        currentPassword,
        newPassword,
        confirmNewPassword,
      });
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast.success("Password updated. You can keep using this session.");
    } finally {
      setChangingPassword(false);
    }
  };

  const profileReady = !profileQ.isPending && !profileQ.isError;
  const hasPasswordAccount = Boolean(profile?.hasPassword);
  const needsEmailVerification = Boolean(
    profile && profile.hasPassword && !profile.emailVerifiedAt,
  );

  return (
    <div className="space-y-6">
      <SettingsSectionCard icon={Shield} title="Account overview">
        {profileQ.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : profileQ.isError ? (
          <p className="text-sm text-destructive">
            Could not load account details.{" "}
            <button
              type="button"
              className="font-medium underline underline-offset-2"
              onClick={() => void profileQ.refetch()}
            >
              Retry
            </button>
          </p>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-border/50 bg-muted/15 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Primary email
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {(profile?.email ?? sessionEmail) || "—"}
              </p>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/15 p-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Sign-in method
              </p>
              <p className="mt-1 text-sm font-semibold text-foreground">
                {!profileReady
                  ? "—"
                  : hasPasswordAccount
                    ? "Email and password"
                    : "Google or GitHub"}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {!profileReady
                  ? "Loading sign-in details…"
                  : hasPasswordAccount
                    ? "You can change your password below. Use “Forgot password” if you are locked out."
                    : "Password changes are managed by your identity provider. Connect GitHub under the GitHub tab if you use it for integrations."}
              </p>
              {profileReady && !hasPasswordAccount ? (
                <Button variant="secondary" size="sm" className="mt-3 rounded-xl" asChild>
                  <Link href={SETTINGS_GITHUB_HREF}>
                    <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                    Open GitHub tab
                  </Link>
                </Button>
              ) : null}
            </div>

            {profileReady && hasPasswordAccount ? (
              <div className="rounded-xl border border-border/60 bg-muted/20 px-4 py-3">
                {needsEmailVerification ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-2">
                      <ShieldAlert
                        className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                        aria-hidden
                      />
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Email not verified yet
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Some actions stay safer after you verify. Use the Profile tab to resend
                          the link or open the verification page.
                        </p>
                      </div>
                    </div>
                    <Button variant="secondary" size="sm" className="shrink-0 rounded-xl" asChild>
                      <Link href={SETTINGS_PROFILE_HREF}>
                        Go to Profile
                        <ExternalLink className="ml-1.5 h-3 w-3" aria-hidden />
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-start gap-2">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                      aria-hidden
                    />
                    <div>
                      <p className="text-sm font-medium text-foreground">Email verified</p>
                      <p className="text-xs text-muted-foreground">
                        Your credentials account is in good standing for sign-in and recovery.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        )}
      </SettingsSectionCard>

      {profileQ.isPending ? (
        <SettingsSectionCard icon={KeyRound} title="Password & sign-in">
          <Skeleton className="h-44 w-full rounded-xl" />
        </SettingsSectionCard>
      ) : profileQ.isError ? (
        <SettingsSectionCard icon={KeyRound} title="Password & sign-in">
          <p className="text-sm text-muted-foreground">
            Password tools need your account profile. Fix the error in Account overview above, then
            try again.
          </p>
        </SettingsSectionCard>
      ) : hasPasswordAccount ? (
        <SettingsSectionCard icon={KeyRound} title="Password & sign-in">
          <form className="space-y-4" onSubmit={(e) => void handleChangePassword(e)}>
            <p className="text-sm text-muted-foreground">
              Change your password without signing out. After a successful update, existing reset
              links from email are cleared so only your new password works.
            </p>
            <div className="space-y-2">
              <Label htmlFor="acct-current-password">Current password</Label>
              <PasswordInput
                id="acct-current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="acct-new-password">New password</Label>
              <PasswordInput
                id="acct-new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                autoComplete="new-password"
                className="rounded-xl"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="acct-confirm-password">Confirm new password</Label>
              <PasswordInput
                id="acct-confirm-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                autoComplete="new-password"
                className="rounded-xl"
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <Button
                type="submit"
                className="rounded-xl sm:w-auto"
                disabled={
                  changingPassword ||
                  !currentPassword ||
                  !newPassword ||
                  !confirmNewPassword
                }
              >
                {changingPassword ? "Updating…" : "Update password"}
              </Button>
              <Button variant="ghost" size="sm" className="rounded-xl text-muted-foreground" asChild>
                <Link href={routes.auth.forgotPassword}>Use email reset instead</Link>
              </Button>
            </div>
          </form>
        </SettingsSectionCard>
      ) : (
        <SettingsSectionCard icon={KeyRound} title="Password & sign-in">
          <p className="text-sm text-muted-foreground">
            You signed up with Google or GitHub. There is no platform password on this account.
            Manage your password and two-factor authentication in your provider’s security
            settings, then sign in again here if you change anything.
          </p>
        </SettingsSectionCard>
      )}

      <SettingsSectionCard icon={LogOut} title="Session">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">Sign out on this device</p>
            <p className="text-xs text-muted-foreground">
              Ends your session in this browser. Other devices stay signed in until they time out
              or you sign out there too.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full rounded-xl sm:w-auto"
            onClick={() => {
              void removeUser();
            }}
          >
            <LogOut className="mr-1.5 h-3.5 w-3.5" />
            Sign out
          </Button>
        </div>
      </SettingsSectionCard>

      {profileReady && hasPasswordAccount ? (
        <SettingsSectionCard icon={LifeBuoy} title="Account recovery">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-foreground">Forgot password email</p>
              <p className="text-xs text-muted-foreground">
                If you cannot sign in, request a one-hour reset link to the email on your account.
              </p>
            </div>
            <Button variant="secondary" size="sm" className="w-full rounded-xl sm:w-auto" asChild>
              <Link href={routes.auth.forgotPassword}>
                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                Forgot password
              </Link>
            </Button>
          </div>
        </SettingsSectionCard>
      ) : null}

      <SettingsSectionCard icon={Trash2} title="Danger zone">
        <div className="space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-sm font-semibold text-destructive">Delete account</p>
              <p className="text-xs text-muted-foreground">
                Permanently remove your user, owned projects, team memberships, AI chats, and
                pending invites you created. Shared projects you do not own remain for other
                collaborators.
              </p>
            </div>
            <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
              <DialogTrigger asChild>
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full shrink-0 rounded-xl sm:w-auto"
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                  Delete account…
                </Button>
              </DialogTrigger>
              <DialogContent className="gap-0 overflow-hidden border-border/80 p-0 sm:max-w-md">
                <DialogHeader className="border-b border-border/60 bg-muted/30 px-6 py-5 text-left">
                  <DialogTitle className="font-heading text-xl">
                    Delete your account?
                  </DialogTitle>
                  <DialogDescription className="text-sm text-muted-foreground">
                    This cannot be undone. Review what we will remove, then type{" "}
                    <span className="font-mono font-semibold text-foreground">DELETE</span> to
                    confirm.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 px-6 py-4">
                  {summaryQ.isPending ? (
                    <div className="space-y-2">
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="h-4 w-3/4" />
                    </div>
                  ) : summaryQ.isError ? (
                    <p className="text-sm text-muted-foreground">
                      Could not load deletion summary. You can still proceed if you are sure.
                    </p>
                  ) : summaryQ.data ? (
                    <ul className="list-inside list-disc space-y-1 text-sm text-muted-foreground">
                      <li>
                        <span className="font-medium text-foreground">
                          {summaryQ.data.ownedProjectCount}
                        </span>{" "}
                        owned project
                        {summaryQ.data.ownedProjectCount === 1 ? "" : "s"} (messages and team data
                        on those projects are removed)
                      </li>
                      <li>
                        <span className="font-medium text-foreground">
                          {summaryQ.data.teamMembershipCount}
                        </span>{" "}
                        team membership
                        {summaryQ.data.teamMembershipCount === 1 ? "" : "s"} on other people’s
                        projects
                      </li>
                      <li>
                        <span className="font-medium text-foreground">
                          {summaryQ.data.pendingInvitesSentCount}
                        </span>{" "}
                        pending invite
                        {summaryQ.data.pendingInvitesSentCount === 1 ? "" : "s"} you created
                      </li>
                    </ul>
                  ) : null}
                  <div className="space-y-2">
                    <Label htmlFor="delete-confirm">Confirmation</Label>
                    <Input
                      id="delete-confirm"
                      value={deleteConfirmText}
                      onChange={(e) => setDeleteConfirmText(e.target.value)}
                      placeholder="Type DELETE"
                      className="rounded-xl font-mono"
                      autoComplete="off"
                    />
                  </div>
                </div>
                <DialogFooter className="gap-2 border-t border-border/60 bg-muted/20 px-6 py-4 sm:justify-end">
                  <Button
                    variant="secondary"
                    className="rounded-xl"
                    onClick={() => setDeleteOpen(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="destructive"
                    className="rounded-xl"
                    onClick={() => void handleDelete()}
                    disabled={deleting || deleteConfirmText.trim() !== "DELETE"}
                  >
                    {deleting ? "Deleting…" : "Delete account permanently"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </SettingsSectionCard>
    </div>
  );
}
