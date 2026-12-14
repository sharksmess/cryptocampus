import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Avertissement } from "@/components/Avertissement";
import { SiteHeader } from "@/components/SiteHeader";
import { sessionUserIdOf } from "@/lib/session";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CryptoCampus", template: "%s · CryptoCampus" },
  description: "Apprendre les bases des crypto-actifs, pas à pas.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const connected = (await sessionUserIdOf(await headers())) !== null;
  return (
    <html lang="fr">
      <body>
        <SiteHeader connected={connected} />
        <Avertissement />
        <main className="contenu">{children}</main>
      </body>
    </html>
  );
}
