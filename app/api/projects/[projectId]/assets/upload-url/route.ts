import { auth } from "@/auth"
import { createAssetUpload, MAX_ASSET_BYTES } from "@/server/project/assets"
import { isWorkspaceError } from "@/server/workspace/errors"

export const runtime = "nodejs"

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type Body = {
  name?: string
  contentType?: string
  bytes?: number
}

export async function POST(
  req: Request,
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

    let body: Body
    try {
      body = (await req.json()) as Body
    } catch {
      return Response.json(
        { ok: false, error: "Invalid JSON body." },
        { status: 400 },
      )
    }

    const name = typeof body.name === "string" ? body.name : ""
    const contentType = typeof body.contentType === "string" ? body.contentType : ""
    const bytes = Number(body.bytes)

    const data = await createAssetUpload(userId, projectId, {
      name,
      contentType,
      bytes,
    })

    return Response.json({
      ok: true,
      data,
      limits: { maxBytes: MAX_ASSET_BYTES },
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
              : err.code === "CONFLICT"
                ? 409
                : err.code === "BAD_REQUEST"
                  ? 400
                  : 500
      return Response.json({ ok: false, error: err.message }, { status })
    }
    console.error("[assets/upload-url] error:", err)
    return Response.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Something went wrong.",
      },
      { status: 500 },
    )
  }
}
