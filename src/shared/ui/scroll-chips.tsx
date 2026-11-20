"use client";

import type { Route } from "next";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "./cn";
import { scrollEdges, type ScrollEdges } from "./scroll-edges";

export interface ScrollChip {
  key: string;
  href: string;
  label: string;
  active: boolean;
}

const CHIP = "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-4 text-label-md no-underline outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const FADE = "pointer-events-none absolute inset-y-0 w-8 from-background to-transparent";

/**
 * One-row filter chips that scroll sideways (links, so filtering needs no script). The active chip
 * is brought into view and a fade on each side signals that there is more to scroll.
 */
export function ScrollChips({ label, chips }: { label: string; chips: readonly ScrollChip[] }) {
  const scroller = useRef<HTMLElement>(null);
  const [edges, setEdges] = useState<ScrollEdges>({ start: false, end: false });
  const activeKey = chips.find((c) => c.active)?.key;

  const measure = useCallback(() => {
    const el = scroller.current;
    if (el) setEdges(scrollEdges(el.scrollLeft, el.clientWidth, el.scrollWidth));
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>("[aria-current]");
    if (active) el.scrollLeft = Math.max(0, active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
    // Client navigation between categories keeps this mounted: re-centre when the active chip changes.
  }, [measure, activeKey]);

  return (
    <div className="relative max-w-full min-w-0">
      <nav ref={scroller} aria-label={label} onScroll={measure} className="flex gap-2 overflow-x-auto overscroll-x-contain py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {chips.map((c) => (
          <Link
            key={c.key}
            href={c.href as Route}
            aria-current={c.active ? "true" : undefined}
            className={cn(CHIP, c.active ? "border-brand bg-brand-soft font-semibold text-brand-soft-foreground" : "border-border bg-card hover:border-border-strong")}
          >
            {c.label}
          </Link>
        ))}
      </nav>
      <span aria-hidden className={cn(FADE, "left-0 bg-linear-to-r", !edges.start && "hidden")} />
      <span aria-hidden className={cn(FADE, "right-0 bg-linear-to-l", !edges.end && "hidden")} />
    </div>
  );
}
