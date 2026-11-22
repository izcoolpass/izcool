import type { ReactNode } from "react";
import { ZecaAvatar } from "./brand";
import { cn } from "./cn";

/**
 * Every empty screen says why it is empty and what to do next (D55). "Nenhum dado disponível" is
 * forbidden copy.
 */
export function EmptyState({
  icon,
  title,
  reason,
  action,
  zeca = false,
  className,
}: {
  icon?: ReactNode;
  title: string;
  reason: ReactNode;
  action?: ReactNode;
  /** Student and partner areas only: Zeca and a cobalt balloon instead of the icon. */ zeca?: boolean;
  className?: string;
}) {
  if (zeca) {
    return (
      <div
        className={cn(
          "flex flex-col items-center gap-3 rounded-card bg-brand-soft px-5 py-7 text-center",
          className,
        )}
      >
        <ZecaAvatar size={96} />
        <div className="flex w-full flex-col gap-1.5 rounded-sheet bg-cobalt px-4 py-3.5 text-white">
          <h2 className="text-title-md">{title}</h2>
          <p className="text-body-md font-medium">{reason}</p>
        </div>
        {action ? (
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            {action}
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-2.5 rounded-card bg-subtle px-6 py-10 text-center",
        className,
      )}
    >
      <span
        aria-hidden
        className="mb-1.5 grid size-14 place-items-center rounded-full bg-card text-subtle-foreground shadow-sm ring-1 ring-card-ring [&_svg]:size-6"
      >
        {icon}
      </span>
      <h2 className="text-title-md">{title}</h2>
      <p className="max-w-[40ch] text-body-md text-subtle-foreground">
        {reason}
      </p>
      {action ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>
      ) : null}
    </div>
  );
}

/** 1–10 s waits (manual § Carregamento). Under 300 ms show nothing. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "block h-3 animate-pulse rounded-md bg-muted [animation-duration:1.6s]",
        className,
      )}
    />
  );
}

/** >10 s: a real progress bar with a count. `value` undefined = indeterminate. */
export function ProgressBar({
  label,
  value,
  max = 100,
}: {
  label: string;
  value?: number;
  max?: number;
}) {
  const pct =
    value === undefined
      ? undefined
      : Math.min(100, Math.round((value / max) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      {...(value !== undefined ? { "aria-valuenow": value } : {})}
      className="h-2 overflow-hidden rounded-full bg-muted"
    >
      <span
        className={cn(
          "block h-full rounded-full bg-brand",
          pct === undefined && "w-1/3 animate-pulse",
        )}
        style={pct === undefined ? undefined : { width: `${pct}%` }}
      />
    </div>
  );
}

export interface Step {
  label: string;
}

/** Wizard steps: done is green with a check, current is blue with aria-current (manual § Etapas). */
export function Steps({
  steps,
  current,
}: {
  steps: readonly Step[];
  current: number;
}) {
  return (
    <ol className="flex flex-wrap gap-2">
      {steps.map((step, i) => {
        const state = i < current ? "done" : i === current ? "current" : "todo";
        return (
          <li
            key={step.label}
            aria-current={state === "current" ? "step" : undefined}
            className={cn(
              "flex min-w-36 flex-1 items-center gap-2 text-sm text-muted-foreground",
              state === "current" && "font-semibold text-foreground",
              "[&:not(:last-child)]:after:h-[1.5px] [&:not(:last-child)]:after:min-w-3 [&:not(:last-child)]:after:flex-1 [&:not(:last-child)]:after:bg-border [&:not(:last-child)]:after:content-['']",
            )}
          >
            <span
              className={cn(
                "tabular grid size-7 shrink-0 place-items-center rounded-full border-[1.5px] border-border-strong text-[13px] font-bold",
                state === "done" && "border-approved bg-approved text-card",
                state === "current" && "border-brand bg-brand text-white",
              )}
            >
              {state === "done" ? "✓" : i + 1}
            </span>
            <span>
              {step.label}
              {state === "done" ? (
                <span className="sr-only"> (concluída)</span>
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
