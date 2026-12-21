import type { NextRequest } from "next/server";
import { DEFAULT_PROFILE } from "@/lib/config";
import { renderPreview } from "@/lib/og";
import { parseFormat, SHARE_PARAMS } from "@/lib/share";
import { ProfileError } from "@/lib/steam";

// GET /api/og?p=<profile>&format=<format>&c=<config> → 1200×630 JPEG for link previews.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const profile = q.get(SHARE_PARAMS.profile) || DEFAULT_PROFILE;
  if (profile.length > 300) return new Response("Bad profile", { status: 400 });
  const format = parseFormat(q.get(SHARE_PARAMS.format)) ?? "landscape";

  try {
    const jpeg = await renderPreview(profile, format, q.get(SHARE_PARAMS.config));
    return new Response(new Uint8Array(jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        // The URL holds the whole design, so the CDN can keep it; Steam data refreshes daily.
        "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    if (err instanceof ProfileError) {
      return new Response(err.code, { status: err.code === "invalid" ? 400 : err.code === "not_found" ? 404 : 502 });
    }
    console.error(err);
    return new Response("unavailable", { status: 502 });
  }
}
