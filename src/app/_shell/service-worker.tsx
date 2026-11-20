"use client";

import { useEffect } from "react";

/** Registers /sw.js (D92) in production builds only; dev keeps hot reload free of a worker. */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  }, []);
  return null;
}
