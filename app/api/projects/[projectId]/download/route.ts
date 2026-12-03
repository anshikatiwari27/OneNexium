import { Readable } from "node:stream"
import { auth } from "@/auth"
import { streamProjectZip } from "@/server/project/download"
import { isWorkspaceError } from "@/server/workspace/errors"

export const runtime = "nodejs"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ projectId: string }> },
) {
  try {
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) {
      return Response.json(
        { ok: false, error: "Sign in required." },
        { status: 401 },
      )
    }

    const { projectId } = await ctx.params
    if (!projectId || !UUID_RE.test(projectId)) {
      return Response.json(
        { ok: false, error: "Invalid project id." },
        { status: 400 },
      )
    }

    const { stream, fileName, fileCount } = await streamProjectZip(
      userId,
      projectId,
    )

    const webStream = Readable.toWeb(stream) as ReadableStream

    return new Response(webStream, {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        "X-File-Count": String(fileCount),
        "Cache-Control": "no-store",
      },
    })
  } catch (err) {
    if (isWorkspaceError(err)) {
      const status =
        err.code === "UNAUTHORIZED"
          ? 401
          : err.code === "FORBIDDEN"
            ? 403
            : err.code === "NOT_FOUND"
              ? 404
              : err.code === "BAD_REQUEST"
                ? 400
                : 500
      return Response.json({ ok: false, error: err.message }, { status })
    }
    console.error("[projects/download] error:", err)
    return Response.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Something went wrong.",
      },
      { status: 500 },
    )
  }
}
