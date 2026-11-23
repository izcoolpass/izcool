import { ChevronDown, CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type AlertTone = "info" | "success" | "warning" | "danger" | "neutral";

const TONE: Record<AlertTone, string> = {
  info: "bg-brand-soft text-brand-soft-foreground border-brand/30",
  success: "bg-approved-bg text-approved border-approved-fill/40",
  warning: "bg-warning-bg text-warning border-orange-400/50",
  danger: "bg-denied-bg text-denied border-red-500/60",
  neutral: "bg-subtle text-subtle-foreground border-border",
};

const ICON: Record<AlertTone, ReactNode> = {
  info: <Info aria-hidden />,
  success: <CircleCheck aria-hidden />,
  warning: <TriangleAlert aria-hidden />,
  danger: <CircleAlert aria-hidden />,
  neutral: <Info aria-hidden />,
};

/**
 * Inline alert (manual § Alerta): the bold title states the fact, the body says what to do,
 * at most one action. Danger interrupts screen readers; the rest are polite.
 */
export function Alert({ tone = "info", title, children, details, action, className }: { tone?: AlertTone; title: ReactNode; children?: ReactNode; /** Long explanation: hidden behind "Ver detalhes" / "Ocultar detalhes" (native <details>, keyboard and screen reader friendly). */ details?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-card border p-4 text-body-md [&>svg]:mt-px [&>svg]:size-5 [&>svg]:shrink-0", TONE[tone], className)}>
      {ICON[tone]}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="font-semibold">{title}</p>
        {children ? <div className="text-foreground/90 [&_a]:font-semibold">{children}</div> : null}
        {details ? (
          <details className="group">
            <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1 font-semibold underline underline-offset-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus [&::-webkit-details-marker]:hidden">
              <ChevronDown aria-hidden className="size-4 transition-transform group-open:rotate-180" />
              <span className="group-open:hidden">Ver detalhes</span>
              <span className="hidden group-open:inline">Ocultar detalhes</span>
            </summary>
            <div className="mt-1 flex flex-col gap-3 border-t border-current/20 pt-3 text-foreground/90">{details}</div>
          </details>
        ) : null}
        {action ? <div className="mt-2 flex flex-wrap gap-2">{action}</div> : null}
      </div>
    </div>
  );
}
