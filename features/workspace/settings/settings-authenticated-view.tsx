"use client";

import { useCallback, useState } from "react";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { motion } from "motion/react";
import { Save, Settings } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/shared/components/ui/tabs";
import { updateProfileNameAction } from "@/features/workspace/actions/workspace-actions";
import { invalidateProfileSettingsQuery } from "@/features/workspace/store";
import {
  PageShell,
  PageHeader,
} from "@/shared/components/workspace-ui";
import {
  DEFAULT_SETTINGS_TAB,
  isSettingsTabId,
  type SettingsTabId,
} from "./model";
import { ProfileSettingsPanel } from "./profile-settings-panel";
import { AccountSettingsPanel } from "./account-settings-panel";
import { TeamInvitationsPanel } from "./team-invitations-panel";
import { GitHubSettingsPanel } from "./github-settings-panel";

function resolveTabFromSearchParams(
  searchParams: ReturnType<typeof useSearchParams>,
): SettingsTabId {
  const raw = searchParams.get("tab");
  return isSettingsTabId(raw) ? raw : DEFAULT_SETTINGS_TAB;
}

export function SettingsAuthenticatedView() {
  const { data: session, update } = useSession();
  const qc = useQueryClient();
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const tab = resolveTabFromSearchParams(searchParams);

  const setTab = useCallback(
    (next: SettingsTabId) => {
      const params = new URLSearchParams(searchParams.toString());
      if (next === DEFAULT_SETTINGS_TAB) {
        params.delete("tab");
      } else {
        params.set("tab", next);
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  if (!session?.user) {
    return null;
  }

  const sessionName = session.user.name ?? "";
  const sessionEmail = session.user.email ?? "";
  const baseName = savedName ?? sessionName;
  const displayName = nameDraft ?? baseName;

  const handleSave = async () => {
    if (!displayName.trim()) {
      toast.error("Name cannot be empty");
      return;
    }
    setSaving(true);
    try {
      const r = await updateProfileNameAction(displayName.trim());
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      setSavedName(displayName.trim());
      setNameDraft(null);
      await update({
        user: {
          name: displayName.trim(),
        },
      });
      await invalidateProfileSettingsQuery(qc);
      toast.success("Display name saved");
    } finally {
      setSaving(false);
    }
  };

  const hasChanges =
    nameDraft !== null && nameDraft.trim() !== baseName.trim();

  const handleProfileImageCommitted = async (next: string | null) => {
    await update({
      user: {
        image: next,
      },
    });
  };

  return (
    <PageShell>
      <PageHeader
        eyebrow={{ icon: Settings, label: "Workspace" }}
        title="Settings"
        description="Manage your account, profile, team, and integrations."
        actions={
          tab === "profile" && hasChanges ? (
            <motion.div initial={false} animate={{ opacity: 1, scale: 1 }}>
              <Button
                size="lg"
                onClick={handleSave}
                disabled={saving}
                className="h-11 rounded-xl px-5 shadow-md hover:shadow-[var(--nx-shadow-primary-hover)]"
              >
                <Save className="mr-1.5 h-3.5 w-3.5" />
                {saving ? "Saving…" : "Save changes"}
              </Button>
            </motion.div>
          ) : null
        }
      />

      <div className="mx-auto w-full max-w-3xl">
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as SettingsTabId)}
          className="w-full"
        >
          <TabsList className="h-auto min-h-10 w-full flex-wrap gap-1 sm:flex-nowrap">
            <TabsTrigger value="profile" className="min-w-[6rem]">
              Profile
            </TabsTrigger>
            <TabsTrigger value="account" className="min-w-[6rem]">
              Account
            </TabsTrigger>
            <TabsTrigger value="team" className="min-w-[6rem]">
              Team
            </TabsTrigger>
            <TabsTrigger value="github" className="min-w-[6rem]">
              GitHub
            </TabsTrigger>
          </TabsList>

          <TabsContent value="profile">
            <motion.div
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.04 }}
            >
              <ProfileSettingsPanel
                tabActive={tab === "profile"}
                profileImageUrl={session.user.image}
                displayName={displayName}
                sessionEmail={sessionEmail}
                onDisplayNameChange={(v) => setNameDraft(v)}
                onProfileImageCommitted={handleProfileImageCommitted}
              />
            </motion.div>
          </TabsContent>

          <TabsContent value="account">
            <motion.div
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.04 }}
            >
              <AccountSettingsPanel tabActive={tab === "account"} />
            </motion.div>
          </TabsContent>

          <TabsContent value="team">
            <motion.div
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.04 }}
            >
              <TeamInvitationsPanel tabActive={tab === "team"} />
            </motion.div>
          </TabsContent>

          <TabsContent value="github">
            <motion.div
              initial={false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: 0.04 }}
            >
              <GitHubSettingsPanel />
            </motion.div>
          </TabsContent>
        </Tabs>
      </div>
    </PageShell>
  );
}
