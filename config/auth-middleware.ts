/** Re-export path helpers for backwards compatibility — source of truth is `auth-paths.ts`. */
export {
  AUTH_PROTECTED_PREFIXES,
  isAuthProtectedPath,
  isAuthenticatedProductPath,
  isOnboardingRoute,
  ONBOARDING_PATHNAME,
  requiresCompletedOnboarding,
} from "./auth-paths"
