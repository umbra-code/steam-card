import type { NextRequest } from "next/server";
import { fetchProfile, ProfileError } from "@/lib/steam";

export async function GET(request: NextRequest) {
  const input = request.nextUrl.searchParams.get("profile") ?? "";
  if (input.length > 300) {
    return Response.json({ error: "invalid" }, { status: 400 });
  }
  try {
    const profile = await fetchProfile(input);
    return Response.json(profile, {
      headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" },
    });
  } catch (err) {
    if (err instanceof ProfileError) {
      const status = err.code === "invalid" ? 400 : err.code === "not_found" ? 404 : 502;
      return Response.json({ error: err.code }, { status });
    }
    console.error(err);
    return Response.json({ error: "unavailable" }, { status: 502 });
  }
}
