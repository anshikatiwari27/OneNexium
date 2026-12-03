/**
 * Human-readable labels for every MCP tool the AI core exposes.
 *
 * Keep the keys in sync with `TOOL_NAMESPACE` in `server/ai/mcp-client.ts` so a
 * missing label degrades gracefully to a title-cased fallback.
 */

export interface ToolLabel {
  title: string
  running: string
  done: string
  icon: "file" | "folder" | "hammer" | "wand" | "rocket" | "secret"
}

const TOOL_LABELS: Record<string, ToolLabel> = {
  list_files: {
    title: "Listing files",
    running: "Reading project structure…",
    done: "Project structure loaded",
    icon: "folder",
  },
  create_project: {
    title: "Creating project",
    running: "Initializing project template…",
    done: "Project template ready",
    icon: "folder",
  },
  read_file: {
    title: "Reading file",
    running: "Reading file…",
    done: "File read",
    icon: "file",
  },
  write_file: {
    title: "Writing file",
    running: "Writing file…",
    done: "File saved",
    icon: "file",
  },
  apply_diff: {
    title: "Editing file",
    running: "Applying changes…",
    done: "Changes applied",
    icon: "wand",
  },
  trigger_build: {
    title: "Building",
    running: "Starting build…",
    done: "Build started",
    icon: "hammer",
  },
  get_build_status: {
    title: "Build status",
    running: "Checking build…",
    done: "Build status updated",
    icon: "hammer",
  },
  get_build_errors: {
    title: "Fetching errors",
    running: "Fetching build errors…",
    done: "Errors loaded",
    icon: "hammer",
  },
  create_s3_folder: {
    title: "Preparing storage",
    running: "Preparing cloud storage…",
    done: "Storage ready",
    icon: "rocket",
  },
  provision_tenant_schema: {
    title: "Provisioning database",
    running: "Creating tenant database…",
    done: "Database ready",
    icon: "rocket",
  },
  provision_tenant_namespace: {
    title: "Provisioning tenant",
    running: "Setting up tenant…",
    done: "Tenant provisioned",
    icon: "rocket",
  },
  store_secret: {
    title: "Saving secret",
    running: "Storing secret…",
    done: "Secret stored",
    icon: "secret",
  },
  get_secret: {
    title: "Loading secret",
    running: "Loading secret…",
    done: "Secret loaded",
    icon: "secret",
  },
  save_project_state: {
    title: "Saving state",
    running: "Saving project state…",
    done: "Project state saved",
    icon: "wand",
  },
  build_docker_image: {
    title: "Building image",
    running: "Building Docker image…",
    done: "Image ready",
    icon: "hammer",
  },
  start_container: {
    title: "Deploying",
    running: "Starting container…",
    done: "Container live",
    icon: "rocket",
  },
  register_traefik_route: {
    title: "Registering route",
    running: "Registering HTTPS route…",
    done: "HTTPS route active",
    icon: "rocket",
  },
  run_smoke_tests: {
    title: "Smoke tests",
    running: "Running smoke tests…",
    done: "Smoke tests passed",
    icon: "rocket",
  },
  run_lint: {
    title: "Lint check",
    running: "Running lint checks…",
    done: "Lint checks complete",
    icon: "hammer",
  },
  run_nfr_check: {
    title: "Quality check",
    running: "Running quality checks…",
    done: "Quality checks complete",
    icon: "hammer",
  },
  run_quality_heal: {
    title: "Auto-fixing",
    running: "Applying auto-fixes…",
    done: "Auto-fixes applied",
    icon: "wand",
  },
}

function titleCase(tool: string): string {
  return tool
    .split("_")
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ")
}

export function getToolLabel(tool: string): ToolLabel {
  return (
    TOOL_LABELS[tool] ?? {
      title: titleCase(tool),
      running: `${titleCase(tool)}…`,
      done: `${titleCase(tool)} complete`,
      icon: "wand",
    }
  )
}
