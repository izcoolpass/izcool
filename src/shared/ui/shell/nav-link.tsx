"use client";

import type { Route } from "next";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SoonTag } from "../badge";
import { cn } from "../cn";

export interface NavItem {
  href: Route;
  label: string;
  icon: ReactNode;
  /** Mark for work waiting here (a `CountBubble`, usually streamed in); renders nothing when there is none. */
  badge?: ReactNode;
  /** Shown but not navigable: "EM BREVE". */
  soon?: boolean;
  /** Match only the exact path (for section roots like /escola). */
  exact?: boolean;
}

export interface NavGroup {
  title?: string;
  items: readonly NavItem[];
}

export function isActive(pathname: string, item: Pick<NavItem, "href" | "exact">): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Sidebar entry: 36px, 16px icon, active = brand-soft + semibold + aria-current (manual § Navegação). */
export function SidebarLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  const pathname = usePathname();
  const base = "flex min-h-9 items-center gap-2.5 rounded-control px-3 text-sm whitespace-nowrap no-underline [&_svg]:size-4 [&_svg]:shrink-0";
  if (item.soon) {
    return (
      <span aria-disabled className={cn(base, "cursor-default text-muted-foreground")}>
        {item.icon}
        <span className="flex-1">{item.label}</span>
        <SoonTag />
      </span>
    );
  }
  const active = isActive(pathname, item);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(base, active ? "bg-brand-soft font-semibold text-brand-soft-foreground" : "text-foreground hover:bg-muted")}
    >
      {item.icon}
      <span className="flex-1">{item.label}</span>
      {item.badge}
    </Link>
  );
}

/** Bottom tab of the student app (manual § App do aluno). The mark sits on the icon's corner and is read after the label. */
export function TabLink({ item }: { item: NavItem }) {
  const pathname = usePathname();
  const active = isActive(pathname, item);
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex min-h-11 flex-col items-center justify-center gap-0.5 text-[11px] leading-[14px] no-underline [&_svg]:size-6",
        active ? "font-semibold text-brand-text" : "text-muted-foreground",
      )}
    >
      {item.icon}
      {item.label}
      {item.badge ? <span className="pointer-events-none absolute top-0 left-1/2 ml-1.5 flex">{item.badge}</span> : null}
    </Link>
  );
}
