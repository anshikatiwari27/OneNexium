/**
 * Pure process.env reads — safe for Edge (middleware) and Node (pages, actions).
 */

export function hasAuthSecretEnv(): boolean {
  return Boolean(
    process.env.AUTH_SECRET?.trim() || process.env.NEXTAUTH_SECRET?.trim(),
  )
}

export function getGoogleOAuthPair(): { id: string; secret: string } | null {
  const id =
    process.env.AUTH_GOOGLE_ID?.trim() || process.env.GOOGLE_CLIENT_ID?.trim()
  const secret =
    process.env.AUTH_GOOGLE_SECRET?.trim() ||
    process.env.GOOGLE_CLIENT_SECRET?.trim()
  if (!id || !secret) return null
  return { id, secret }
}

export function getGitHubOAuthPair(): { id: string; secret: string } | null {
  const id =
    process.env.AUTH_GITHUB_ID?.trim() ||
    process.env.GITHUB_CLIENT_ID?.trim() ||
    process.env.GITHUB_ID?.trim()
  const secret =
    process.env.AUTH_GITHUB_SECRET?.trim() ||
    process.env.GITHUB_CLIENT_SECRET?.trim() ||
    process.env.GITHUB_SECRET?.trim()
  if (!id || !secret) return null
  return { id, secret }
}

export function getAuthEnvFlags() {
  return {
    secretReady: hasAuthSecretEnv(),
    databaseReady: Boolean(process.env.DATABASE_URL?.trim()),
    googleReady: getGoogleOAuthPair() !== null,
    githubReady: getGitHubOAuthPair() !== null,
  }
}

export function canUseEmailAuth(flags = getAuthEnvFlags()) {
  return flags.secretReady && flags.databaseReady
}

export function canUseGoogleAuth(flags = getAuthEnvFlags()) {
  return flags.secretReady && flags.googleReady
}

export function canUseGitHubAuth(flags = getAuthEnvFlags()) {
  return flags.secretReady && flags.githubReady
}

export function canSignIn(flags = getAuthEnvFlags()) {
  return (
    flags.secretReady &&
    (flags.databaseReady || flags.googleReady || flags.githubReady)
  )
}

export function canSignUp(flags = getAuthEnvFlags()) {
  return flags.secretReady && flags.databaseReady
}
