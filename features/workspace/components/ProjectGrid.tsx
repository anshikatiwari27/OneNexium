"use client"

import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Globe,
  Lock,
  MoreHorizontal,
  Trash2,
  ExternalLink,
  FolderOpen,
} from "lucide-react";
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { useRemoveProject } from "@/features/workspace/store";
import type { WorkspaceProject } from "@/features/workspace/types";
import {
  Empty,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  EmptyDescription,
} from "@/shared/components/ui/empty";
import { BRAND_GRADIENT } from "@/shared/lib/brand";
import { ProjectSiteThumbnail } from "@/features/workspace/components/project-site-thumbnail";

function ProjectCard({
  project,
  index,
}: {
  project: WorkspaceProject;
  index: number;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const removeProject = useRemoveProject();
  const router = useRouter();

  const handleDelete = async () => {
    setMenuOpen(false);
    try {
      await removeProject(project._id);
      toast.success("Project deleted");
    } catch {
      toast.error("Failed to delete project");
    }
  };

  const handleOpen = () => {
    router.push(`/project/${project._id}`);
  };

  const timeAgo = formatDistanceToNow(new Date(project.lastEditedAt), {
    addSuffix: true,
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.05 }}
      className="group relative bg-background rounded-xl border border-foreground/5 overflow-hidden transition-all hover:border-primary/15 hover:shadow-lg hover:shadow-[var(--nx-card-shadow-hover)] cursor-pointer"
      onClick={handleOpen}
    >
      {/* Live site preview when deployed; placeholder otherwise */}
      <ProjectSiteThumbnail project={project} variant="card-compact" />

      {/* Card body */}
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-foreground truncate">
              {project.name}
            </h3>
            <p className="text-xs text-foreground/35 mt-0.5 truncate">
              Edited {timeAgo}
            </p>
          </div>

          {/* Menu */}
          <div className="relative">
            <button
              onClick={(e) => {
                e.stopPropagation();
                setMenuOpen(!menuOpen);
              }}
              className="w-7 h-7 rounded-md flex items-center justify-center text-foreground/25 hover:text-foreground/60 hover:bg-foreground/5 opacity-0 group-hover:opacity-100 transition-all cursor-pointer"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={(e) => {
                    e.stopPropagation();
                    setMenuOpen(false);
                  }}
                />
                <div className="absolute right-0 top-8 z-50 w-40 bg-background rounded-lg border border-foreground/8 shadow-lg shadow-foreground/5 py-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleOpen();
                      setMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-foreground/70 hover:bg-foreground/[0.03] transition-colors cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete();
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 text-sm text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-foreground/5">
          <div className="flex items-center gap-1 text-[10px] text-foreground/30 font-medium">
            {project.visibility === "public" ? (
              <Globe className="w-3 h-3" />
            ) : (
              <Lock className="w-3 h-3" />
            )}
            {project.visibility === "public" ? "Public" : "Private"}
          </div>
          <div
            className="ml-auto px-2 py-0.5 rounded-full text-[10px] font-medium text-white"
            style={{ background: BRAND_GRADIENT }}
          >
            {project.status}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

export default function ProjectGrid({
  projects,
}: {
  projects: WorkspaceProject[];
}) {
  if (projects.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <FolderOpen />
          </EmptyMedia>
          <EmptyTitle>No projects yet</EmptyTitle>
          <EmptyDescription>
            Describe what you want to build above and we&apos;ll create it for you
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {projects.map((project, i) => (
        <ProjectCard key={project._id} project={project} index={i} />
      ))}
    </div>
  );
}
