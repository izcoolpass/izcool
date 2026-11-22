import type { ReactNode } from "react";
import { ZecaAvatar } from "./brand";
import { cn } from "./cn";

/** Full-page system state (403, 429, 404, 500): icon tile (or Zeca on 404 and offline), one h1, what happened, what to do. Centred, actions full width. */
export function SystemPage({
  icon,
  title,
  children,
  actions,
  tone = "neutral",
  zeca = false,
}: {
  icon?: ReactNode;
  title: string;
  children: ReactNode;
  actions?: ReactNode;
  tone?: "neutral" | "warning" | "danger";
  zeca?: boolean;
}) {
  return (
    <main
      id="conteudo"
      className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-5 text-center px-5 py-12"
    >
      {zeca ? (
        <ZecaAvatar size={96} />
      ) : (
        <span
          aria-hidden
          className={cn(
            "grid size-12 place-items-center rounded-card [&_svg]:size-6",
            tone === "danger"
              ? "bg-denied-bg text-denied"
              : tone === "warning"
                ? "bg-warning-bg text-warning"
                : "bg-subtle text-subtle-foreground",
          )}
        >
          {icon}
        </span>
      )}
      <h1 className="text-headline-sm">{title}</h1>
      <div className="flex w-full flex-col gap-2 text-body-lg text-muted-foreground">
        {children}
      </div>
      {actions ? (
        <div className="flex w-full flex-col gap-3 pt-2 text-left">
          {actions}
        </div>
      ) : null}
    </main>
  );
}
