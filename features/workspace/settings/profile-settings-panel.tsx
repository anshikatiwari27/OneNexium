"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  User,
  Mail,
  CalendarClock,
  Fingerprint,
  ShieldCheck,
  ShieldAlert,
  Copy,
  RefreshCw,
  Compass,
  Sparkles,
  KeyRound,
  Hash,
} from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";

import { routes } from "@/config/routes";
import { resendMyEmailVerificationAction } from "@/features/workspace/actions/workspace-actions";
import {
  invalidateProfileSettingsQuery,
  useProfileSettings,
} from "@/features/workspace/store";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Skeleton } from "@/shared/components/ui/skeleton";
import { ProfilePhotoSection } from "./profile-photo-section";
import { SettingsSectionCard } from "./settings-section-card";

function formatShortDate(iso: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

type ProfileSettingsPanelProps = {
  /** When false, profile API queries stay disabled to avoid extra round-trips on other tabs. */
  tabActive: boolean;
  profileImageUrl: string | null | undefined;
  displayName: string;
  sessionEmail: string;
  onDisplayNameChange: (value: string) => void;
  onProfileImageCommitted: (next: string | null) => Promise<void>;
};

export function ProfileSettingsPanel({
  tabActive,
  profileImageUrl,
  displayName,
  sessionEmail,
  onDisplayNameChange,
  onProfileImageCommitted,
}: ProfileSettingsPanelProps) {
  const qc = useQueryClient();
  const profileQ = useProfileSettings({ enabled: tabActive });
  const [resendBusy, setResendBusy] = useState(false);

  /** `undefined` while loading; `null` if no DB row (unexpected while signed in). */
  const profile = profileQ.data;

  const handleImageCommitted = async (next: string | null) => {
    await onProfileImageCommitted(next);
    await invalidateProfileSettingsQuery(qc);
  };

  const copyUserId = async () => {
    const id = profile?.id;
    if (!id) return;
    try {
      await navigator.clipboard.writeText(id);
      toast.success("User ID copied to clipboard");
    } catch {
      toast.error("Could not copy. Select and copy manually.");
    }
  };

  const handleResendVerification = async () => {
    setResendBusy(true);
    try {
      const r = await resendMyEmailVerificationAction();
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success("Verification email sent. Check your inbox (and spam).");
    } finally {
      setResendBusy(false);
    }
  };

  const needsEmailVerification = Boolean(
    profile && profile.hasPassword && !profile.emailVerifiedAt,
  );

  const signInMethodLabel =
    profile === null || profile === undefined
      ? "—"
      : profile.hasPassword
        ? "Email and password"
        : "Google or GitHub";

  const onboardingSnapshot =
    profile &&
    profile.hasCompletedOnboarding &&
    (Boolean(profile.onboardingRole?.trim()) ||
      Boolean(profile.onboardingGoal?.trim()));

  const emailRow = profile?.email ?? sessionEmail;

  return (
    <div className="space-y-6">
      <SettingsSectionCard icon={User} title="Profile">
        <div className="space-y-5">
          <ProfilePhotoSection
            imageUrl={profileImageUrl}
            displayName={displayName}
            onImageCommitted={handleImageCommitted}
          />

          <div className="h-px bg-border/60" />

          <div className="space-y-2">
            <Label htmlFor="name">Display name</Label>
            <Input
              id="name"
              value={displayName}
              onChange={(e) => onDisplayNameChange(e.target.value)}
              placeholder="Your name"
              className="rounded-xl border-border/70 focus-visible:ring-[var(--nx-nav-active-bg)]"
            />
            <p className="text-xs text-muted-foreground">
              Used across the workspace. Saving updates your account and your active
              session immediately.
            </p>
          </div>
        </div>
      </SettingsSectionCard>

      <SettingsSectionCard icon={Mail} title="Email & verification">
        {profileQ.isPending ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-full rounded-xl" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : profileQ.isError ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
            Could not load email status.{" "}
            <button
              type="button"
              className="font-medium underline underline-offset-2"
              onClick={() => void profileQ.refetch()}
            >
              Try again
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email-readonly">Email</Label>
              <div className="flex items-center gap-2 rounded-xl border border-border/50 bg-muted/30 px-3 py-2">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span
                  id="email-readonly"
                  className="min-w-0 truncate text-sm text-muted-foreground"
                >
                  {emailRow || "No email on file"}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {profile && profile.hasPassword
                  ? "Your sign-in email. To change it, contact support — linked accounts keep a stable identity for billing and invites."
                  : profile && !profile.hasPassword
                    ? "Managed by your Google or GitHub account. Update it with your provider, then sign in again to refresh."
                    : "Your primary email for this workspace."}
              </p>
            </div>

            <div className="rounded-xl border border-border/60 bg-muted/20 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                {profile === null ? (
                  <span className="text-xs text-muted-foreground">
                    We could not load verification status for your account.{" "}
                    <button
                      type="button"
                      className="font-medium text-foreground underline underline-offset-2"
                      onClick={() => void profileQ.refetch()}
                    >
                      Refresh
                    </button>
                  </span>
                ) : needsEmailVerification ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-medium text-amber-950 dark:text-amber-100">
                      <ShieldAlert className="h-3.5 w-3.5" aria-hidden />
                      Verification required
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Confirm your email to keep your account secure.
                    </span>
                  </>
                ) : (
                  <>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-950 dark:text-emerald-100">
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                      Verified
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {profile?.hasPassword
                        ? "You can sign in with your password."
                        : "Your provider has confirmed this email."}
                    </span>
                  </>
                )}
              </div>

              {needsEmailVerification ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="rounded-xl"
                    disabled={resendBusy}
                    onClick={() => void handleResendVerification()}
                  >
                    <RefreshCw
                      className={`mr-1.5 h-3.5 w-3.5 ${resendBusy ? "animate-spin" : ""}`}
                    />
                    {resendBusy ? "Sending…" : "Resend verification email"}
                  </Button>
                  <Button variant="ghost" size="sm" className="rounded-xl" asChild>
                    <Link href={routes.auth.verifyEmail}>
                      Open verification page
                    </Link>
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </SettingsSectionCard>

      <SettingsSectionCard icon={Fingerprint} title="Account details">
        {profileQ.isPending ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl" />
            <Skeleton className="h-20 rounded-xl sm:col-span-2" />
          </div>
        ) : profileQ.isError ? (
          <p className="text-sm text-muted-foreground">
            Details load with your profile above.{" "}
            <button
              type="button"
              className="font-medium text-foreground underline underline-offset-2"
              onClick={() => void profileQ.refetch()}
            >
              Retry
            </button>
          </p>
        ) : profile === null || profile === undefined ? (
          <p className="text-sm text-muted-foreground">
            Account details are not available yet.{" "}
            <button
              type="button"
              className="font-medium text-foreground underline underline-offset-2"
              onClick={() => void profileQ.refetch()}
            >
              Retry
            </button>
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border/50 bg-muted/15 p-4">
              <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <KeyRound className="h-3.5 w-3.5" aria-hidden />
                Sign-in method
              </div>
              <p className="text-sm font-semibold text-foreground">{signInMethodLabel}</p>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/15 p-4">
              <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden />
                Member since
              </div>
              <p className="text-sm font-semibold text-foreground">
                {formatShortDate(profile.memberSince)}
              </p>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/15 p-4 sm:col-span-2">
              <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <Hash className="h-3.5 w-3.5" aria-hidden />
                User ID
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <code className="break-all text-xs text-muted-foreground sm:text-sm">
                  {profile.id}
                </code>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="shrink-0 rounded-xl"
                  onClick={() => void copyUserId()}
                >
                  <Copy className="mr-1.5 h-3.5 w-3.5" />
                  Copy
                </Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                Share with support when you need help with your account.
              </p>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/15 p-4 sm:col-span-2">
              <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                Profile last updated
              </div>
              <p className="text-sm font-semibold text-foreground">
                {formatShortDate(profile.profileUpdatedAt)}
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-2 h-8 rounded-lg px-2 text-xs text-muted-foreground"
                onClick={() => void profileQ.refetch()}
              >
                Refresh from server
              </Button>
            </div>
          </div>
        )}
      </SettingsSectionCard>

      {onboardingSnapshot ? (
        <SettingsSectionCard icon={Compass} title="Onboarding snapshot">
          <div className="flex items-start gap-3 rounded-xl border border-border/50 bg-muted/15 p-4">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[color:var(--nx-violet)]" />
            <div className="min-w-0 space-y-3 text-sm">
              <p className="text-muted-foreground">
                You completed first-run onboarding. Here is what we saved — you can
                change your display name above anytime; role and goal stay as a
                reference for personalization.
              </p>
              {profile?.onboardingRole?.trim() ? (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Role
                  </p>
                  <p className="font-medium text-foreground">{profile.onboardingRole}</p>
                </div>
              ) : null}
              {profile?.onboardingGoal?.trim() ? (
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Goal
                  </p>
                  <p className="text-foreground">{profile.onboardingGoal}</p>
                </div>
              ) : null}
            </div>
          </div>
        </SettingsSectionCard>
      ) : null}
    </div>
  );
}
