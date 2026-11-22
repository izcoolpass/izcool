import { CircleCheck, Circle, Download } from "lucide-react";
import { Avatar } from "@/shared/ui/avatar";
import { Badge, type BadgeTone } from "@/shared/ui/badge";
import { cn } from "@/shared/ui/cn";

/** "Exemplo" tag: every mock that shows made-up data says so. */
export const ExampleBadge = () => <Badge tone="info">Exemplo</Badge>;

/** The school's "Primeiros passos" card (fictional progress). */
export function Checklist({ className }: { className?: string }) {
  const steps: readonly [string, boolean][] = [
    ["Enviar o logo e escolher a cor da escola", true],
    ["Cadastrar ou importar os alunos", true],
    ["Entregar os códigos de ativação", false],
    ["Ter uma loja parceira ativa", false],
    ["Aprovar a primeira foto", false],
  ];
  return (
    <div aria-hidden className={cn("flex w-75 max-w-full flex-col gap-1.5 rounded-[1.25rem] bg-white p-5 text-night shadow-lg", className)}>
      <p className="font-display text-[17px] font-bold">Primeiros passos da escola</p>
      <p className="text-[13px] text-neutral-700">2 de 5 passos feitos.</p>
      <span className="h-2 rounded-full bg-muted">
        <span className="block h-2 w-2/5 rounded-full bg-cobalt" />
      </span>
      <ul className="pt-1.5">
        {steps.map(([label, done], i) => (
          <li key={label} className={cn("flex items-center gap-2.5 py-2.5", i > 0 && "border-t border-border")}>
            {done ? <CircleCheck className="size-5 shrink-0 text-mint" /> : <Circle className="size-5 shrink-0 text-placeholder" />}
            <span className={cn("text-sm leading-5", done ? "text-neutral-700" : "font-semibold")}>{label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const PARTNERS: readonly { name: string; category: string; badge: string; tone: BadgeTone }[] = [
  { name: "Cantina Sabor & Arte", category: "Alimentação", badge: "Ativa", tone: "success" },
  { name: "Papelaria Central", category: "Livraria e papelaria", badge: "Pausada", tone: "warning" },
  { name: "Açaí do Parque", category: "Alimentação", badge: "Aguardando a loja", tone: "warning" },
  { name: "Livraria Página Um", category: "Livraria e papelaria", badge: "Ativa", tone: "success" },
];

/** The school's partner list (fictional stores, "Exemplo"). */
export function PartnerList({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("w-full rounded-3xl bg-card p-4 shadow-md ring-1 ring-card-ring md:max-w-140 md:p-6", className)}>
      <div className="flex items-center justify-between pb-2">
        <p className="font-display text-lg font-bold">Lojas parceiras</p>
        <ExampleBadge />
      </div>
      {PARTNERS.map((p, i) => (
        <div key={p.name} className={cn("flex items-center gap-3 py-3.5", i > 0 && "border-t border-border")}>
          <Avatar name={p.name} size="lg" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-[15px] leading-5 font-semibold">{p.name}</span>
            <span className="text-xs text-muted-foreground">{p.category}</span>
          </span>
          <Badge tone={p.tone}>{p.badge}</Badge>
        </div>
      ))}
    </div>
  );
}

const HISTORY: readonly [string, string, string, string, BadgeTone][] = [
  ["12/11", "AB12-CD34", "Bruno Sá", "Registrado", "success"],
  ["12/11", "CM45-EF67", "Lívia Costa", "Registrado", "success"],
  ["11/11", "JF78-GH90", "Bruno Sá", "Cancelado", "danger"],
  ["10/11", "PA23-KL45", "Lívia Costa", "Registrado", "success"],
];

/** The store's history table: code, attendant and status, never CPF, name or photo. */
export function HistoryTable({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("w-full rounded-3xl bg-card p-4 shadow-md ring-1 ring-card-ring md:max-w-150 md:p-6", className)}>
      <div className="flex flex-col gap-2 pb-3 md:flex-row md:items-center md:justify-between">
        <p className="font-display text-lg font-bold">Histórico da loja</p>
        <div className="flex items-center gap-2">
          <ExampleBadge />
          <span className="inline-flex h-8 items-center gap-1.5 rounded-control border border-border px-3 text-[13px] font-semibold">
            <Download className="size-3.5" />
            Exportar CSV
          </span>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_1.4fr_1.4fr_auto] items-center gap-x-3 text-sm">
        {["Data", "Código", "Atendente", "Situação"].map((h) => (
          <span key={h} className="py-2 text-xs font-medium text-muted-foreground">{h}</span>
        ))}
        {HISTORY.map(([date, code, who, status, tone]) => (
          <div key={code} className="col-span-4 grid grid-cols-subgrid items-center border-t border-border py-3.5">
            <span>{date}</span>
            <span className="font-semibold">{code}</span>
            <span>{who}</span>
            <Badge tone={tone}>{status}</Badge>
          </div>
        ))}
      </div>
    </div>
  );
}
