import type { Viewport } from "next";
import type { ReactNode } from "react";
import { SiteShell } from "@/modules/site";
import { brand } from "@/shared/config/brand";

export const viewport: Viewport = { themeColor: brand.themeColor, width: "device-width", initialScale: 1 };

export default function SiteLayout({ children }: { children: ReactNode }) {
  return <SiteShell>{children}</SiteShell>;
}
