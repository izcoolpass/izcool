"use client";

import { useEffect } from "react";
import { toast } from "@/shared/ui/toast-store";
import { firstStepsKey, shouldAnnounceFirstSteps } from "./first-steps-toast";

/** Renders nothing. After hydration, announces the finished first steps once per store and browser. */
export function FirstStepsToast({ partnerId, allDone }: { partnerId: string; allDone: boolean }) {
  useEffect(() => {
    if (!allDone) return;
    let shown = false;
    try {
      shown = window.localStorage.getItem(firstStepsKey(partnerId)) !== null;
    } catch {
      // Storage blocked: fall through and announce; the page still works.
    }
    if (!shouldAnnounceFirstSteps(allDone, shown)) return;
    toast.success("A loja está pronta.", { description: "Os primeiros passos estão feitos. Já dá para registrar descontos." });
    try {
      window.localStorage.setItem(firstStepsKey(partnerId), "1");
    } catch {
      // Cannot remember it; the toast may show again on the next visit.
    }
  }, [partnerId, allDone]);
  return null;
}
