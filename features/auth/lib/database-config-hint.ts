/**
 * User-facing hints when Postgres / DATABASE_URL is missing or connections fail.
 * (Secrets bootstrap can leave DATABASE_URL empty if AWS SM is not reachable locally.)
 */

function awsPrefix(): string | undefined {
  return process.env.AWS_SECRETS_PREFIX?.trim() || undefined
}

/** Short message for toast when DATABASE_URL is unset after bootstrap. */
export function missingDatabaseUrlMessage(): string {
  if (awsPrefix() && process.env.AWS_SECRETS_BOOTSTRAP !== "0") {
    return [
      "DATABASE_URL is not set.",
      "If you develop locally without AWS Secrets Manager, create .env.local with: AWS_SECRETS_BOOTSTRAP=0, DATABASE_URL (Postgres URL), AUTH_SECRET — then npm run db:push and restart the dev server.",
      `Or ensure AWS can read secret ${awsPrefix()}/DATABASE_URL.`,
    ].join(" ")
  }
  return "Add DATABASE_URL to .env.local, run npm run db:push, then restart. See .env.development.example."
}

/** Map common DB driver errors to actionable copy (signup / server actions). */
export function formatDatabaseUserError(err: unknown): string {
  if (!(err instanceof Error)) {
    return "Could not reach the database. Check DATABASE_URL, Postgres, and run npm run db:push."
  }
  const m = err.message

  if (/ECONNREFUSED|connect ECONNREFUSED/i.test(m)) {
    return "Cannot connect to Postgres (connection refused). Is the database running? Check DATABASE_URL host and port."
  }
  if (/ENOTFOUND|getaddrinfo/i.test(m)) {
    return "Cannot resolve the database host in DATABASE_URL. Check the hostname."
  }
  if (/password authentication failed|28P01/i.test(m)) {
    return "Database login failed. Check the user and password in DATABASE_URL."
  }
  if (/timeout|ETIMEDOUT/i.test(m)) {
    return "Database connection timed out. Check network, security groups (RDS), and DATABASE_URL."
  }
  if (/does not exist|42P01|relation ["']?users/i.test(m)) {
    return 'Table "users" is missing. Run npm run db:push or npm run db:migrate against this database.'
  }
  if (/self-signed certificate|certificate verify failed|UNABLE_TO_VERIFY_LEAF_SIGNATURE/i.test(m)) {
    return "TLS error talking to Postgres. For RDS, ensure DATABASE_URL uses ssl (e.g. ?sslmode=require) or DATABASE_SSL=require."
  }

  if (process.env.NODE_ENV === "development") {
    return `Database error: ${m}`
  }
  return "Could not create account. Check Postgres, DATABASE_URL, and schema (npm run db:push)."
}
