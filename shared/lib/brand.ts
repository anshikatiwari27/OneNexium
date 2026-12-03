// Shared brand constants — aligned with `app/globals.css` enterprise theme

/** Primary CTA / assistant emphasis — blue scale only (premium, not noisy). */
export const BRAND_GRADIENT = "linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)"

export const BRAND_COLORS = {
  primary: "#2563EB",
  primaryHover: "#1D4ED8",
  primaryDarkMode: "#3B82F6",
  primaryHoverDarkMode: "#60A5FA",
  secondary: "#4B5563",
  dark: "#0B0B0F",
  lightBg: "#FFFFFF",
  surfaceBg: "#F9FAFB",
  accentPurple: "#7C3AED",
  accentPurpleHover: "#6D28D9",
} as const

/**
 * Served from `public/` — no third-party CDN.
 * Must match a real file under `public/` (headers, footers, auth, workspace shell, emails).
 */
export const LOGO_URL = "/logo.png"

/**
 * Same asset as `LOGO_URL` — kept for email layout call sites that expect a distinct constant.
 * PNG renders reliably across Gmail/Outlook.
 */
export const TRANSACTIONAL_EMAIL_LOGO_URL = "/logo.png"
export const APP_NAME = "OneNexium"
