import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";
import { brand } from "@/shared/config/brand";
import { isDemoMode } from "@/shared/infrastructure/env";
import { DemoBanner } from "@/shared/ui/demo-banner";
import { Toaster } from "@/shared/ui/toaster";
import { Analytics } from "./_shell/analytics";
import { ServiceWorker } from "./_shell/service-worker";
import { inter, jetbrainsMono, outfit } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: brand.name, template: `%s · ${brand.name}` },
  description: brand.tagline,
  applicationName: brand.name,
  icons: { icon: "/icons/favicon-32.png", apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: brand.shortName, statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f8ff" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0b26" },
  ],
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Reading headers makes every render dynamic, so the per-request CSP nonce from src/proxy.ts applies.
  const requestHeaders = await headers();
  const nonce = requestHeaders.get("x-nonce") ?? undefined;
  // D124: the marketing site is a plain public page: no app shell (demo banner, toasts, service worker, product metrics).
  const isSite = requestHeaders.get("x-surface") === "site";
  return (
    <html lang="pt-BR" className={`${inter.variable} ${jetbrainsMono.variable} ${outfit.variable}`}>
      <head>
        {/* React Aria reads this to nonce the <style> it injects (enforced CSP, V07). */}
        <meta name="csp-nonce" nonce={nonce} />
      </head>
      <body className="min-h-dvh">
        {!isSite && isDemoMode() ? <DemoBanner /> : null}
        {children}
        {isSite ? null : (
          <>
            <Toaster />
            <ServiceWorker />
            <Analytics />
          </>
        )}
      </body>
    </html>
  );
}
