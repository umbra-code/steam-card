import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Dev only: lets phones/tablets on the local network open `npm run dev`
  // (e.g. http://192.168.100.81:3000). Has no effect on production builds.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*"],
  partialPrefetching: true,
  // Link-preview images are drawn on the server with a native canvas…
  serverExternalPackages: ["@napi-rs/canvas"],
  // …using these fonts and the example profile's art, read from disk at runtime.
  outputFileTracingIncludes: {
    "/api/og": ["./src/assets/fonts/*.ttf", "./public/demo/*"],
  },
};

export default nextConfig;
