import { Readable, PassThrough } from "node:stream"
import archiver from "archiver"

import { listAllObjects, getObjectBuffer } from "@/server/aws/s3"
import { WorkspaceError } from "@/server/workspace/errors"
import { requireProjectAccess } from "./access"

const SKIP_PREFIXES = [
  "node_modules/",
  ".next/",
  ".git/",
  "__pycache__/",
  ".cache/",
]

const MAX_FILES = 5000
const MAX_TOTAL_BYTES = 500 * 1024 * 1024

function shouldSkip(relativePath: string): boolean {
  return SKIP_PREFIXES.some((p) => relativePath.startsWith(p) || relativePath.includes(`/${p}`))
}

export type ProjectZipResult = {
  stream: Readable
  fileName: string
  fileCount: number
}

export async function streamProjectZip(
  userId: string,
  projectId: string,
): Promise<ProjectZipResult> {
  const { project } = await requireProjectAccess(userId, projectId)

  const bucket = process.env.AWS_S3_BUCKET?.trim()
  if (!bucket) {
    throw new WorkspaceError("SERVER", "S3 storage is not configured.")
  }

  const prefix = `user-projects/${projectId}/`
  const allObjects = await listAllObjects(bucket, prefix)

  const files = allObjects.filter((obj) => {
    const rel = obj.key.slice(prefix.length)
    return rel.length > 0 && !shouldSkip(rel)
  })

  if (files.length === 0) {
    throw new WorkspaceError(
      "NOT_FOUND",
      "No source files found for this project. Build the project first.",
    )
  }

  if (files.length > MAX_FILES) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      `Project has too many files (${files.length}). Maximum is ${MAX_FILES}.`,
    )
  }

  const totalBytes = files.reduce((sum, f) => sum + f.size, 0)
  if (totalBytes > MAX_TOTAL_BYTES) {
    throw new WorkspaceError(
      "BAD_REQUEST",
      `Project is too large (${(totalBytes / (1024 * 1024)).toFixed(0)}MB). Maximum is ${MAX_TOTAL_BYTES / (1024 * 1024)}MB.`,
    )
  }

  const safeName = (project.name || "project")
    .replace(/[^a-zA-Z0-9_\- ]/g, "")
    .trim()
    .slice(0, 60) || "project"
  const fileName = `${safeName}.zip`

  const passthrough = new PassThrough()
  const archive = archiver("zip", { zlib: { level: 6 } })

  archive.on("error", (err) => {
    passthrough.destroy(err)
  })

  archive.pipe(passthrough)

  ;(async () => {
    try {
      for (const file of files) {
        const rel = file.key.slice(prefix.length)
        const buf = await getObjectBuffer(bucket, file.key)
        if (buf) {
          archive.append(buf, { name: rel })
        }
      }
      await archive.finalize()
    } catch (err) {
      archive.abort()
      passthrough.destroy(err instanceof Error ? err : new Error(String(err)))
    }
  })()

  return {
    stream: passthrough,
    fileName,
    fileCount: files.length,
  }
}
