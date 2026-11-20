import type { ReactNode } from "react";
import { cn } from "./cn";

/** Full-page system state (403, 429, 404, 500, maintenance): icon, one h1, what happened, what to do. */
export function SystemPage({ icon, title, children, actions, tone = "neutral" }: { icon: ReactNode; title: string; children: ReactNode; actions?: ReactNode; tone?: "neutral" | "warning" | "danger" }) {
  return (
    <main id="conteudo" className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-5 px-5 py-12">
      <span
        aria-hidden
        className={cn(
          "grid size-12 place-items-center rounded-card [&_svg]:size-6",
          tone === "danger" ? "bg-denied-bg text-denied" : tone === "warning" ? "bg-warning-bg text-warning" : "bg-subtle text-subtle-foreground",
        )}
      >
        {icon}
      </span>
      <h1 className="text-headline-sm">{title}</h1>
      <div className="flex flex-col gap-2 text-body-lg text-muted-foreground">{children}</div>
      {actions ? <div className="flex flex-col gap-3 pt-2">{actions}</div> : null}
    </main>
  );
}
