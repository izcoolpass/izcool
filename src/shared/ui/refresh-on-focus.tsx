"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { shouldRefresh } from "./scroll-edges";

const MIN_GAP_MS = 30_000;

/**
 * Re-fetches the server data of the page when the tab becomes visible again or the window regains
 * focus, at most once every 30 seconds. Renders nothing. It skips while a dialog is open: coming back
 * from a file picker or the print dialog must not reload a list under a half-typed reason.
 */
export function RefreshOnFocus({ minGapMs = MIN_GAP_MS }: { minGapMs?: number }) {
  const router = useRouter();
  const last = useRef(0);

  useEffect(() => {
    last.current = Date.now();
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      if (document.querySelector("[role=dialog],[role=alertdialog]")) return;
      const now = Date.now();
      if (!shouldRefresh(now, last.current, minGapMs)) return;
      last.current = now;
      router.refresh();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [router, minGapMs]);

  return null;
}
