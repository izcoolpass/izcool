"use client";

import { X } from "lucide-react";
import { useSyncExternalStore, type ReactNode } from "react";
import { cn } from "./cn";

export type BannerTone = "danger" | "warning" | "info" | "inverse";

const TONE: Record<BannerTone, string> = {
  danger: "bg-denied-bg text-denied",
  warning: "bg-warning-bg text-warning",
  info: "bg-brand-soft text-brand-soft-foreground",
  inverse: "bg-inverse text-inverse-foreground",
};

const SEVERITY: Record<BannerTone, number> = { danger: 3, inverse: 2, warning: 1, info: 0 };

export interface BannerSpec {
  id: string;
  tone: BannerTone;
  message: ReactNode;
  action?: ReactNode;
}

/** Only one system banner at a time: the most severe wins (manual § Banner de sistema). */
export function mostSevere(banners: readonly BannerSpec[]): BannerSpec | undefined {
  return [...banners].sort((a, b) => SEVERITY[b.tone] - SEVERITY[a.tone])[0];
}

type Where = "session" | "local" | null;
const storageFor = (tone: BannerTone): Where => (tone === "warning" ? "session" : tone === "info" ? "local" : null);
const listeners = new Set<() => void>();

function readDismissed(id: string, where: Where): boolean {
  if (!where) return false;
  try {
    return (where === "session" ? sessionStorage : localStorage).getItem(`banner:${id}`) === "1";
  } catch {
    return false;
  }
}

function writeDismissed(id: string, where: Where) {
  if (!where) return;
  try {
    (where === "session" ? sessionStorage : localStorage).setItem(`banner:${id}`, "1");
  } catch {
    // Storage blocked (private mode): the banner simply stays visible.
  }
  listeners.forEach((notify) => notify());
}

/** Danger and inverse cannot be dismissed; warning is remembered per session, info forever. Never on the counter. */
export function SystemBanner({ banner }: { banner: BannerSpec }) {
  const where = storageFor(banner.tone);
  const dismissed = useSyncExternalStore(
    (notify) => {
      listeners.add(notify);
      return () => listeners.delete(notify);
    },
    () => readDismissed(banner.id, where),
    () => false,
  );
  if (dismissed) return null;
  return (
    <div role={banner.tone === "danger" ? "alert" : "status"} className={cn("flex min-h-11 items-center gap-3 px-4 py-2.5 text-body-md", TONE[banner.tone])}>
      <div className="min-w-0 flex-1 [&_b]:font-semibold">{banner.message}</div>
      {banner.action}
      {where ? (
        <button
          type="button"
          aria-label="Fechar aviso"
          className="grid size-8 place-items-center rounded-md hover:bg-neutral-500/15"
          onClick={() => writeDismissed(banner.id, where)}
        >
          <X aria-hidden className="size-4" />
        </button>
      ) : null}
    </div>
  );
}
