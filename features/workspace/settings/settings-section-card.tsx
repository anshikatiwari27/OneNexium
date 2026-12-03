"use client";

import type { ComponentType, ReactNode } from "react";

export function SettingsSectionCard({
  icon: Icon,
  title,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-border/60 bg-card p-6 shadow-[var(--nx-card-shadow)] sm:p-8">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--nx-nav-pill-bg)] ring-1 ring-[var(--nx-nav-active-border)]">
          <Icon className="h-4 w-4 text-[color:var(--nx-violet)]" />
        </div>
        <h2 className="font-heading text-base font-semibold text-foreground">
          {title}
        </h2>
      </div>
      {children}
    </section>
  );
}
