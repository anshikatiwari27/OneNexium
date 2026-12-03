import {
  CreateSecretCommand,
  DeleteSecretCommand,
  GetSecretValueCommand,
  PutSecretValueCommand,
  SecretsManagerClient,
  UpdateSecretCommand,
} from "@aws-sdk/client-secrets-manager"
import {
  GetParameterCommand,
  SSMClient,
} from "@aws-sdk/client-ssm"

import { awsRegion } from "./region"

let client: SecretsManagerClient | null = null
let ssmClient: SSMClient | null = null

function getClient(): SecretsManagerClient {
  if (!client) {
    client = new SecretsManagerClient({ region: awsRegion() })
  }
  return client
}

function getSsmClient(): SSMClient {
  if (!ssmClient) {
    ssmClient = new SSMClient({ region: awsRegion() })
  }
  return ssmClient
}

async function tryGetSsmParameter(name: string): Promise<string | null> {
  const ssmName = name.startsWith("/") ? name : `/${name}`
  try {
    const out = await getSsmClient().send(
      new GetParameterCommand({ Name: ssmName }),
    )
    return out.Parameter?.Value ?? null
  } catch {
    return null
  }
}

/**
 * Fetch a config/secret string — tries SSM Parameter Store first (free),
 * falls back to Secrets Manager.
 */
export async function getSecretString(secretId: string): Promise<string> {
  const ssmValue = await tryGetSsmParameter(secretId)
  if (ssmValue !== null) return ssmValue

  const out = await getClient().send(
    new GetSecretValueCommand({ SecretId: secretId }),
  )
  if (out.SecretString) return out.SecretString
  if (out.SecretBinary) {
    return Buffer.from(out.SecretBinary).toString("utf8")
  }
  throw new Error(`Secret ${secretId} has no string or binary payload`)
}

/**
 * Resolve secret id: if `name` has no `/`, prefix with AWS_SECRETS_PREFIX (e.g. onenexium/platform/).
 */
export function resolveSecretId(name: string): string {
  const prefix = process.env.AWS_SECRETS_PREFIX?.replace(/\/$/, "") ?? ""
  if (!prefix || name.includes("/") || name.startsWith("arn:")) {
    return name
  }
  return `${prefix}/${name}`
}

function projectSecretsPrefix(): string {
  return (
    process.env.AWS_PROJECT_SECRETS_PREFIX?.replace(/\/$/, "") ||
    "onenexium/project"
  )
}

/**
 * Canonical Secrets Manager id for a per-project secret.
 * Layout: `{AWS_PROJECT_SECRETS_PREFIX}/{projectId}/{key}`.
 */
export function resolveProjectSecretId(
  projectId: string,
  key: string,
): string {
  return `${projectSecretsPrefix()}/${projectId}/${key}`
}

/**
 * Create a project secret. If a secret with the same id already exists, falls
 * back to PutSecretValue so the call is effectively upsert-safe.
 */
export async function createProjectSecret(params: {
  projectId: string
  key: string
  value: string
  description?: string
}): Promise<{ secretId: string }> {
  const secretId = resolveProjectSecretId(params.projectId, params.key)
  try {
    await getClient().send(
      new CreateSecretCommand({
        Name: secretId,
        SecretString: params.value,
        Description:
          params.description ??
          `Project ${params.projectId} secret ${params.key}`,
        Tags: [
          { Key: "projectId", Value: params.projectId },
          { Key: "managedBy", Value: "onenexium-platform" },
        ],
      }),
    )
  } catch (err) {
    const code = (err as { name?: string } | null)?.name ?? ""
    if (code === "ResourceExistsException") {
      await getClient().send(
        new PutSecretValueCommand({
          SecretId: secretId,
          SecretString: params.value,
        }),
      )
    } else {
      throw err
    }
  }
  return { secretId }
}

/**
 * Replace the value of an existing project secret (rotation).
 */
export async function rotateProjectSecret(
  secretId: string,
  value: string,
): Promise<void> {
  await getClient().send(
    new PutSecretValueCommand({
      SecretId: secretId,
      SecretString: value,
    }),
  )
}

export async function updateProjectSecretDescription(
  secretId: string,
  description: string,
): Promise<void> {
  await getClient().send(
    new UpdateSecretCommand({
      SecretId: secretId,
      Description: description,
    }),
  )
}

/**
 * Delete a project secret. Uses a recovery window (7d) so accidental deletes
 * can be restored; pass `forceDelete: true` to skip the window.
 */
export async function deleteProjectSecret(
  secretId: string,
  options: { forceDelete?: boolean } = {},
): Promise<void> {
  await getClient().send(
    new DeleteSecretCommand({
      SecretId: secretId,
      ForceDeleteWithoutRecovery: options.forceDelete ?? false,
      RecoveryWindowInDays: options.forceDelete ? undefined : 7,
    }),
  )
}
