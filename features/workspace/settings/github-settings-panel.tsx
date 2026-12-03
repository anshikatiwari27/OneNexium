"use client";

import { Github, ExternalLink, GitBranch, Star } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { SettingsSectionCard } from "./settings-section-card";

export function GitHubSettingsPanel() {
  return (
    <SettingsSectionCard icon={Github} title="GitHub">
      <div className="space-y-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Connect GitHub
            </p>
            <p className="text-xs text-muted-foreground">
              Link your GitHub account to import repositories and enable
              deployments
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full rounded-xl sm:w-auto"
            asChild
          >
            <a
              href="https://github.com/login/oauth/authorize"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Github className="mr-1.5 h-3.5 w-3.5" />
              Connect
              <ExternalLink className="ml-1.5 h-3 w-3 opacity-60" />
            </a>
          </Button>
        </div>

        <div className="h-px bg-border/60" />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Repositories
            </p>
            <p className="text-xs text-muted-foreground">
              Manage which repositories are accessible from your workspace
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full rounded-xl sm:w-auto"
            asChild
          >
            <a
              href="https://github.com/settings/installations"
              target="_blank"
              rel="noopener noreferrer"
            >
              <GitBranch className="mr-1.5 h-3.5 w-3.5" />
              Manage
              <ExternalLink className="ml-1.5 h-3 w-3 opacity-60" />
            </a>
          </Button>
        </div>

        <div className="h-px bg-border/60" />

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-foreground">
              Open source
            </p>
            <p className="text-xs text-muted-foreground">
              Star us on GitHub — contributions and feedback welcome
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            className="w-full rounded-xl sm:w-auto"
            asChild
          >
            <a
              href="https://github.com/onenexium"
              target="_blank"
              rel="noopener noreferrer"
            >
              <Star className="mr-1.5 h-3.5 w-3.5" />
              Star on GitHub
              <ExternalLink className="ml-1.5 h-3 w-3 opacity-60" />
            </a>
          </Button>
        </div>
      </div>
    </SettingsSectionCard>
  );
}
