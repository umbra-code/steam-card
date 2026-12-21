/**
 * Real Steam profile shown when someone opens the site for the first time
 * (and by the "View example" button). Override with NEXT_PUBLIC_DEFAULT_PROFILE.
 */
export const DEFAULT_PROFILE = process.env.NEXT_PUBLIC_DEFAULT_PROFILE || "LethalisUmbra";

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
