import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import ClientStudio from "@/components/ClientStudio";
import { OG_SIZE } from "@/lib/og-size";
import { parseFormat, SHARE_PARAMS } from "@/lib/share";
import { inter } from "./fonts";

const DESCRIPTION =
  "Convierte tu perfil de Steam en una tarjeta para compartir: horizontal, historias de Instagram, cuadrado o 4:5. Exporta PNG o MP4.";

// A shared link (/?p=…&c=…) previews its own card in chat apps and social networks.
export async function generateMetadata({ searchParams }: PageProps<"/">): Promise<Metadata> {
  const q = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const profile = one(q[SHARE_PARAMS.profile])?.trim().slice(0, 100);
  const format = parseFormat(one(q[SHARE_PARAMS.format]));
  const config = one(q[SHARE_PARAMS.config]);

  const image = new URLSearchParams();
  if (profile) image.set(SHARE_PARAMS.profile, profile);
  if (format && format !== "landscape") image.set(SHARE_PARAMS.format, format);
  if (config) image.set(SHARE_PARAMS.config, config);
  const url = `/api/og${image.size ? `?${image}` : ""}`;

  const title = profile ? `${profile} · Playercard` : "Playercard · Tarjetas de perfil de Steam";
  const images = [{ url, ...OG_SIZE, alt: profile ? `Tarjeta de perfil de Steam de ${profile}` : "Tarjeta de perfil de Steam" }];
  return {
    title,
    openGraph: { type: "website", siteName: "Playercard", title, description: DESCRIPTION, images },
    twitter: { card: "summary_large_image", title, description: DESCRIPTION, images },
  };
}

// The metadata reads the link, so it's resolved per request; this marks that as
// intended while the studio itself stays in the static shell.
async function Connection() {
  await connection();
  return null;
}

export default function Home() {
  return (
    <>
      <ClientStudio fontFamily={inter.style.fontFamily} />
      <Suspense fallback={null}>
        <Connection />
      </Suspense>
    </>
  );
}
