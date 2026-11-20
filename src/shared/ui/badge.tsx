import { CircleCheck, CircleDashed, CircleX, Info } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

const TONE: Record<BadgeTone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-approved-bg text-approved",
  warning: "bg-warning-bg text-warning",
  danger: "bg-denied-bg text-denied",
  info: "bg-brand-soft text-brand-soft-foreground",
};

const ICON: Record<BadgeTone, ReactNode> = {
  neutral: <CircleDashed aria-hidden />,
  success: <CircleCheck aria-hidden />,
  warning: <span aria-hidden className="size-1.5 rounded-full bg-warning-dot" />,
  danger: <CircleX aria-hidden />,
  info: <Info aria-hidden />,
};

/** 24px pill, label-sm. Status is always color + icon + text (manual § Selo). */
export function Badge({ tone = "neutral", icon, children, className }: { tone?: BadgeTone; icon?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-3 text-label-sm [&_svg]:size-3 [&_svg]:stroke-[2.25]", TONE[tone], className)}>
      {icon === undefined ? ICON[tone] : icon}
      {children}
    </span>
  );
}

/** Every lifecycle status in the product → one label and tone (manual § STATUS_LABEL). */
export const STATUS_LABEL = {
  active: { label: "Ativo", tone: "success" },
  approved: { label: "Aprovada", tone: "success" },
  trial: { label: "Teste", tone: "info" },
  suspended: { label: "Suspenso", tone: "warning" },
  paused: { label: "Pausado", tone: "warning" },
  invited: { label: "Convidado", tone: "warning" },
  pending: { label: "Pendente", tone: "warning" },
  draft: { label: "Rascunho", tone: "neutral" },
  cancelled: { label: "Cancelado", tone: "danger" },
  blocked: { label: "Bloqueado", tone: "danger" },
  rejected: { label: "Reprovada", tone: "danger" },
  denied: { label: "Negado", tone: "danger" },
  graduated: { label: "Formado", tone: "neutral" },
  dismissed: { label: "Desligado", tone: "neutral" },
  ended: { label: "Encerrada", tone: "neutral" },
  archived: { label: "Arquivado", tone: "neutral" },
  removed: { label: "Removido", tone: "neutral" },
} as const satisfies Record<string, { label: string; tone: BadgeTone }>;

export type KnownStatus = keyof typeof STATUS_LABEL;

export function StatusBadge({ status, label }: { status: KnownStatus; label?: string }) {
  const entry = STATUS_LABEL[status];
  return <Badge tone={entry.tone}>{label ?? entry.label}</Badge>;
}

/** How a count of waiting work is read aloud: "1 pendente", "3 pendentes". */
export function pendingLabel(count: number): string {
  return `${count} ${count === 1 ? "pendente" : "pendentes"}`;
}

/**
 * Red count bubble, "9+" above nine; `soft` for low-urgency counts. The digits are decoration: what
 * is read is the full count with its noun (`label`, or "pendentes"), also inside a link's name.
 * White sits on the fixed `red-600` step, which does not lighten in the dark theme (manual, rule 13).
 */
export function CountBubble({ count, soft = false, label }: { count: number; soft?: boolean; label?: string }) {
  if (!(count > 0)) return null;
  return (
    <span className={cn("tabular inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] leading-none font-bold", soft ? "bg-denied-bg text-denied" : "bg-red-600 text-white")}>
      <span aria-hidden>{count > 9 ? "9+" : count}</span>
      <span className="sr-only">{`, ${label ? `${count} ${label}` : pendingLabel(count)}`}</span>
    </span>
  );
}

export function SoonTag() {
  return <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold tracking-[0.06em] text-muted-foreground">EM BREVE</span>;
}
