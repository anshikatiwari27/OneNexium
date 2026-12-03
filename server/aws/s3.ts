import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"

import { awsRegion } from "./region"

let client: S3Client | null = null

function getClient(): S3Client {
  if (!client) {
    client = new S3Client({ region: awsRegion() })
  }
  return client
}

export async function putObjectUtf8(
  bucket: string,
  key: string,
  body: string,
  contentType = "application/json; charset=utf-8",
): Promise<void> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
  )
}

export async function putObjectBytes(input: {
  bucket: string
  key: string
  body: Buffer
  contentType: string
  cacheControl?: string
}): Promise<void> {
  await getClient().send(
    new PutObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
      ...(input.cacheControl ? { CacheControl: input.cacheControl } : {}),
    }),
  )
}

export async function deleteObject(
  bucket: string,
  key: string,
): Promise<void> {
  await getClient().send(
    new DeleteObjectCommand({ Bucket: bucket, Key: key }),
  )
}

export async function getObjectUtf8(
  bucket: string,
  key: string,
): Promise<string | null> {
  try {
    const out = await getClient().send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    )
    if (!out.Body) return null
    return await out.Body.transformToString("utf-8")
  } catch {
    return null
  }
}

export async function getObjectBuffer(
  bucket: string,
  key: string,
): Promise<Buffer | null> {
  try {
    const out = await getClient().send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    )
    if (!out.Body) return null
    return Buffer.from(await out.Body.transformToByteArray())
  } catch {
    return null
  }
}

/**
 * Return a short-lived presigned URL the browser can PUT to. The caller is
 * expected to supply the same `ContentType` header at upload time.
 */
export async function presignPutObject(input: {
  bucket: string
  key: string
  contentType: string
  expiresInSeconds?: number
  cacheControl?: string
}): Promise<string> {
  const cmd = new PutObjectCommand({
    Bucket: input.bucket,
    Key: input.key,
    ContentType: input.contentType,
    ...(input.cacheControl ? { CacheControl: input.cacheControl } : {}),
  })
  return getSignedUrl(getClient(), cmd, {
    expiresIn: Math.min(Math.max(input.expiresInSeconds ?? 300, 30), 3600),
  })
}

/**
 * Compose a public-facing URL for an S3 key. Prefers
 * `AWS_S3_PUBLIC_BASE_URL` (e.g. CloudFront); falls back to the app-local
 * media proxy at `/api/media/{key}` so images are served through Next.js
 * without requiring public S3 access or a CDN.
 */
export function publicObjectUrl(key: string): string | null {
  const base = process.env.AWS_S3_PUBLIC_BASE_URL?.replace(/\/$/, "") ?? ""
  if (base) return `${base}/${key}`
  const bucket = process.env.AWS_S3_BUCKET
  if (!bucket) return null
  return `/api/media/${key}`
}

export type S3ObjectEntry = { key: string; size: number }

export async function listAllObjects(
  bucket: string,
  prefix: string,
): Promise<S3ObjectEntry[]> {
  const results: S3ObjectEntry[] = []
  let continuationToken: string | undefined
  do {
    const res = await getClient().send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: continuationToken,
      }),
    )
    for (const obj of res.Contents ?? []) {
      if (obj.Key && obj.Size && obj.Size > 0) {
        results.push({ key: obj.Key, size: obj.Size })
      }
    }
    continuationToken = res.IsTruncated ? res.NextContinuationToken : undefined
  } while (continuationToken)
  return results
}

export async function getObjectStream(
  bucket: string,
  key: string,
): Promise<ReadableStream | null> {
  try {
    const out = await getClient().send(
      new GetObjectCommand({ Bucket: bucket, Key: key }),
    )
    return (out.Body as { transformToWebStream(): ReadableStream })?.transformToWebStream() ?? null
  } catch {
    return null
  }
}

const S3_DIRECT_URL_RE =
  /^https:\/\/[a-z0-9_.-]+\.s3\.[a-z0-9-]+\.amazonaws\.com\/(.+)$/i

/**
 * Rewrite legacy direct-S3 URLs (`https://bucket.s3.region.amazonaws.com/key`)
 * to the app media proxy (`/api/media/key`). Pass-through for relative URLs,
 * CDN URLs, and nulls.
 */
export function normalizeStoredMediaUrl(url: string | null | undefined): string | null {
  const trimmed = url?.trim()
  if (!trimmed) return null
  const m = S3_DIRECT_URL_RE.exec(trimmed)
  if (m) return `/api/media/${m[1]}`
  return trimmed
}
