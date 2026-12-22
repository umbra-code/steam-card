/**
 * Shown when someone opens the site for the first time (and by "View example").
 * Empty means the built-in example profile, "Nova"; set NEXT_PUBLIC_DEFAULT_PROFILE
 * to a real Steam profile to use that instead.
 */
export const DEFAULT_PROFILE = process.env.NEXT_PUBLIC_DEFAULT_PROFILE || "";

/**
 * Public origin, for absolute link-preview URLs. On Vercel it comes from the
 * system variables; elsewhere set SITE_URL.
 */
export const SITE_URL =
  process.env.SITE_URL ||
  (process.env.VERCEL_ENV === "production" && process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
      ? `https://${process.env.VERCEL_URL}`
      : "http://localhost:3000");
