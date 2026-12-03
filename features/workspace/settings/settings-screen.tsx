"use client";

import { Suspense } from "react";
import { useSession } from "next-auth/react";
import { Settings } from "lucide-react";

import {
  PageShell,
  PageHeader,
  PageLoading,
} from "@/shared/components/workspace-ui";
import { SettingsAuthenticatedView } from "./settings-authenticated-view";

function SettingsScreenInner() {
  const { data: session, status } = useSession();

  if (status === "loading") {
    return <PageLoading variant="panel" />;
  }

  if (!session?.user) {
    return (
      <PageShell>
        <PageHeader
          eyebrow={{ icon: Settings, label: "Workspace" }}
          title="Settings"
          description="Sign in to manage your account, profile, and team invitations."
          ambient={false}
        />
        <div className="mx-auto max-w-md rounded-2xl border border-border/60 bg-card p-8 text-center shadow-[var(--nx-card-shadow)]">
          <Settings className="mx-auto mb-4 h-10 w-10 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">
            Sign in to manage settings
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            Account, profile, and invitations are available after you sign in.
          </p>
        </div>
      </PageShell>
    );
  }

  return (
    <Suspense fallback={<PageLoading variant="panel" />}>
      <SettingsAuthenticatedView />
    </Suspense>
  );
}

export default function SettingsScreen() {
  return <SettingsScreenInner />;
}
