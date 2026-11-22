import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

/** KPI tile as a <dl>: 28px/700 tabular value, 32px icon tile (manual § Indicadores). */
export function StatCard({ label, value, hint, icon, trend }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; trend?: { direction: "up" | "down"; text: string } }) {
  return (
    <dl className="flex flex-col gap-1.5 rounded-card bg-card p-5 shadow-sm ring-1 ring-card-ring">
      <dt className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
        {label}
        {icon ? <span className="grid size-8 place-items-center rounded-control bg-brand-soft text-brand-soft-foreground [&_svg]:size-4">{icon}</span> : null}
      </dt>
      <dd className="tabular text-headline-sm font-bold tracking-[-0.02em] sm:text-stat">{value}</dd>
      {trend || hint ? (
        <dd className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {trend ? (
            <span className={cn("inline-flex items-center gap-0.5 font-semibold", trend.direction === "up" ? "text-approved" : "text-denied")}>
              {trend.direction === "up" ? <ArrowUpRight aria-hidden className="size-3.5" /> : <ArrowDownRight aria-hidden className="size-3.5" />}
              {trend.text}
            </span>
          ) : null}
          {hint}
        </dd>
      ) : null}
    </dl>
  );
}

export function StatGrid({ children, columns = 4 }: { children: ReactNode; columns?: 2 | 3 | 4 }) {
  const cols = { 2: "grid-cols-2", 3: "sm:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[columns];
  return <div className={cn("grid gap-4", columns !== 2 && "grid-cols-1", cols)}>{children}</div>;
}

/** 6px bar. `value`/`max` are shown as text too — the bar is never the only signal. */
export function Meter({ label, value, max, tone = "brand" }: { label: string; value: number; max: number; tone?: "brand" | "warning" | "denied" }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const fill = { brand: "bg-brand", warning: "bg-warning-dot", denied: "bg-denied-fill" }[tone];
  return (
    <div role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} className="h-1.5 overflow-hidden rounded-full bg-muted">
      <span className={cn("block h-full rounded-full", fill)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** The one blue gradient hero number per screen ("Você já economizou R$ X"). Never on the flat cobalto fill. */
export function HighlightCard({ label, value, description, children }: { label: string; value: ReactNode; description?: ReactNode; children?: ReactNode }) {
  return (
    <section className="flex flex-wrap items-end justify-between gap-5 rounded-sheet bg-linear-135 from-blue-600 to-blue-700 p-7 text-white">
      <div>
        <h2 className="text-xs font-semibold tracking-[0.06em] uppercase opacity-90">{label}</h2>
        <p className="tabular mt-1.5 text-highlight tracking-[-0.03em]">{value}</p>
        {description ? <p className="mt-2 max-w-[52ch] text-body-md">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}
