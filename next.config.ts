import type { NextConfig } from "next";

const securityHeaders: { key: string; value: string }[] = [
  { key: "X-DNS-Prefetch-Control", value: "on" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  /**
   * Server Actions default body limit (~1MB) rejects profile photo FormData before
   * our action runs (500 on POST /app/settings). Must exceed multipart payload +
   * `PROFILE_PHOTO_MAX_UPLOAD_BYTES` in shared/constants/profile-photo.ts.
   */
  experimental: {
    serverActions: {
      bodySizeLimit: "12mb",
    },
    /**
     * Tree-shake icon / UI packages so each file only pulls the modules it imports
     * (smaller client bundles, faster FCP on marketing + workspace).
     */
    optimizePackageImports: [
      "lucide-react",
      "@radix-ui/react-dialog",
      "@radix-ui/react-dropdown-menu",
      "@radix-ui/react-label",
      "@radix-ui/react-select",
      "@radix-ui/react-slot",
      "@radix-ui/react-tabs",
      "@radix-ui/react-tooltip",
      "motion/react",
    ],
  },
  async headers() {
    const headers = [...securityHeaders]
    if (process.env.NODE_ENV === "production") {
      headers.push({
        key: "Strict-Transport-Security",
        value: "max-age=63072000; includeSubDomains; preload",
      })
    }
    return [{ source: "/:path*", headers }]
  },
  async redirects() {
    return [
      {
        source: "/app/home",
        destination: "/app/dashboard",
        permanent: true,
      },
      { source: "/dashboard", destination: "/app/dashboard", permanent: true },
      {
        source: "/dashboard/projects",
        destination: "/app/projects",
        permanent: true,
      },
      {
        source: "/dashboard/create",
        destination: "/app/create",
        permanent: true,
      },
      { source: "/settings", destination: "/app/settings", permanent: true },
    ]
  },
};

export default nextConfig;
