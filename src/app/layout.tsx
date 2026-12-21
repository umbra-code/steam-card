import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/lib/config";
import { inter } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Playercard · Tarjetas de perfil de Steam",
  description:
    "Convierte tu perfil de Steam en una tarjeta para compartir: horizontal, historias de Instagram, cuadrado o 4:5. Exporta PNG o MP4.",
};

export const viewport: Viewport = {
  themeColor: "#0b0912",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
