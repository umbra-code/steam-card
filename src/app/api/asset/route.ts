import type { NextRequest } from "next/server";
import { isSteamAsset as allowed, MAX_IMAGE_BYTES as MAX_BYTES } from "@/lib/steamHosts";

// Image proxy so the canvas stays untainted (some Steam CDNs send no CORS headers).

export async function GET(request: NextRequest) {
  const src = request.nextUrl.searchParams.get("src");
  let url: URL;
  try {
    url = new URL(src ?? "");
  } catch {
    return new Response("Bad src", { status: 400 });
  }
  if (!allowed(url)) return new Response("Host not allowed", { status: 403 });

  const upstream = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  }).catch(() => null);
  if (!upstream || !upstream.ok || !upstream.body) {
    return new Response("Not found", { status: 404 });
  }
  if (!allowed(new URL(upstream.url))) return new Response("Host not allowed", { status: 403 });

  const type = upstream.headers.get("content-type") ?? "application/octet-stream";
  if (!type.startsWith("image/")) return new Response("Not an image", { status: 415 });
  const length = Number(upstream.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return new Response("Too large", { status: 413 });

  return new Response(upstream.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable",
    },
  });
}
