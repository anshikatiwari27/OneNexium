"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { ArrowRight, Heart, Target, Users } from "lucide-react";

const VALUES = [
  {
    icon: Target,
    title: "Ship faster",
    body: "We focus on removing friction between your idea and a live product.",
  },
  {
    icon: Users,
    title: "Built for teams",
    body: "From solo makers to growing teams, workflows stay clear and collaborative.",
  },
  {
    icon: Heart,
    title: "Craft & quality",
    body: "Polished defaults and AI assistance so you spend time on what matters.",
  },
];

export default function AboutPage() {
  return (
    <div className="px-6 pb-24">
      <section className="pt-36 pb-16 max-w-3xl mx-auto text-center">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <span className="inline-block px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-medium mb-6">
            About OneNexium
          </span>
          <h1 className="text-4xl sm:text-5xl font-medium tracking-tight text-balance mb-6">
            We help you turn ideas into real software
          </h1>
          <p className="text-lg text-muted-foreground leading-relaxed">
            OneNexium combines AI-assisted building with a focused workspace so
            you can prototype, iterate, and share without juggling a dozen
            tools.
          </p>
        </motion.div>
      </section>

      <section className="max-w-5xl mx-auto grid gap-6 sm:grid-cols-3">
        {VALUES.map((v, i) => (
          <motion.div
            key={v.title}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 + i * 0.06, duration: 0.4 }}
            className="rounded-3xl border border-border bg-card p-8 text-left shadow-sm"
          >
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-muted/40">
              <v.icon className="h-5 w-5 text-foreground" />
            </div>
            <h2 className="text-lg font-semibold mb-2">{v.title}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {v.body}
            </p>
          </motion.div>
        ))}
      </section>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.35, duration: 0.5 }}
        className="mt-16 flex flex-col items-center justify-center gap-4 sm:flex-row"
      >
        <Link
          href="/signup"
          className="inline-flex items-center gap-2 rounded-full bg-foreground px-6 py-3 text-sm font-medium text-background shadow-lg transition hover:opacity-90"
        >
          Get started
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/"
          className="text-sm font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
        >
          Back to home
        </Link>
      </motion.div>
    </div>
  );
}
