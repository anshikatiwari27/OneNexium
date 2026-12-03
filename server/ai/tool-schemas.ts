/**
 * Single source of truth for tool schemas exposed to Claude.
 *
 * Agent mode uses all 10 tools; healing mode uses a 4-tool subset (codegen
 * read/write only); question intent uses read-only tools.  Import
 * `getToolSchemas(mode)` instead of defining schemas inline.
 */
import type Anthropic from "@anthropic-ai/sdk"

export const ALL_TOOL_SCHEMAS: Anthropic.Messages.Tool[] = [
  {
    name: "list_files",
    description: "List every file in the project.",
    input_schema: {
      type: "object",
      properties: { project_id: { type: "string" } },
      required: ["project_id"],
    },
  },
  {
    name: "create_project",
    description:
      "Initialize the project in the builder with the Next.js template. Call once when the file tree is empty (new project) before writing files.",
    input_schema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        template: {
          type: "string",
          description: "Template id; default is nextjs-base",
        },
      },
      required: ["project_id"],
    },
  },
  {
    name: "read_file",
    description: "Read a single file from the project.",
    input_schema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        file_path: { type: "string" },
      },
      required: ["project_id", "file_path"],
    },
  },
  {
    name: "write_file",
    description: "Create or overwrite a file with the given content.",
    input_schema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        file_path: { type: "string" },
        content: { type: "string" },
      },
      required: ["project_id", "file_path", "content"],
    },
  },
  {
    name: "apply_diff",
    description:
      "Replace `old_str` with `new_str` in a single file. Prefer this for small edits.",
    input_schema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        file_path: { type: "string" },
        old_str: { type: "string" },
        new_str: { type: "string" },
      },
      required: ["project_id", "file_path", "old_str", "new_str"],
    },
  },
  {
    name: "trigger_build",
    description:
      "Kick off a CodeBuild run for the project. Returns a jobId immediately; the platform polls status and self-heals on failure.",
    input_schema: {
      type: "object",
      properties: { project_id: { type: "string" } },
      required: ["project_id"],
    },
  },
  {
    name: "save_project_state",
    description:
      "Persist derived project state (status, pages, production URL) after a significant change.",
    input_schema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        status: { type: "string" },
        pages: {
          type: "array",
          items: {
            type: "object",
            properties: {
              route: { type: "string" },
              componentName: { type: "string" },
            },
            required: ["route", "componentName"],
          },
        },
        production_url: { type: "string" },
      },
      required: ["project_id"],
    },
  },
  // ── Quality gate tools ────────────────────────────────────────────────────
  {
    name: "run_lint",
    description:
      "Run static lint checks (unused imports, console.log, missing 'use client', unresolved imports) on all project files. Returns pass/fail, violations by severity, and auto-fixable count.",
    input_schema: {
      type: "object",
      properties: { project_id: { type: "string" } },
      required: ["project_id"],
    },
  },
  {
    name: "run_nfr_check",
    description:
      "Run non-functional requirements validation (accessibility, SEO, responsive, security, performance) on all project files. Returns scores per category (0-100), violation list, and pass/fail.",
    input_schema: {
      type: "object",
      properties: { project_id: { type: "string" } },
      required: ["project_id"],
    },
  },
  {
    name: "run_quality_heal",
    description:
      "Apply deterministic auto-fixes for violations flagged as auto_fixable by run_lint or run_nfr_check. Pass the violations array from those tools. Returns fixed/remaining counts and modified files.",
    input_schema: {
      type: "object",
      properties: {
        project_id: { type: "string" },
        violations: {
          type: "array",
          items: {
            type: "object",
            properties: {
              rule_id: { type: "string" },
              file: { type: "string" },
              line: { type: "number" },
              severity: { type: "string" },
              message: { type: "string" },
              auto_fixable: { type: "boolean" },
            },
            required: ["rule_id", "file"],
          },
          description:
            "Array of violation objects from run_lint or run_nfr_check results. Each must have at least rule_id and file.",
        },
      },
      required: ["project_id", "violations"],
    },
  },
]

export const HEALING_TOOL_NAMES = [
  "list_files",
  "read_file",
  "write_file",
  "apply_diff",
] as const

export const QUESTION_TOOL_NAMES = ["list_files", "read_file"] as const

export type ToolMode = "agent" | "healing" | "question"

const healingSet = new Set<string>(HEALING_TOOL_NAMES)
const questionSet = new Set<string>(QUESTION_TOOL_NAMES)

export function getToolSchemas(mode: ToolMode): Anthropic.Messages.Tool[] {
  switch (mode) {
    case "healing":
      return ALL_TOOL_SCHEMAS.filter((t) => healingSet.has(t.name))
    case "question":
      return ALL_TOOL_SCHEMAS.filter((t) => questionSet.has(t.name))
    case "agent":
    default:
      return ALL_TOOL_SCHEMAS
  }
}

export function isHealingTool(name: string): boolean {
  return healingSet.has(name)
}
