import { ShieldCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { kindLabel, type ActorRef, type SecurityEventRow } from "@/modules/security";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/feedback";
import { formatInteger } from "@/shared/ui/format";
import { whenLabel } from "../../_filters/filter-fields";
import { SeverityBadge } from "./severity-badge";

const linkClass = "font-semibold text-brand-text hover:underline";

export function ActorCell({ actor }: { actor: ActorRef | null }) {
  if (!actor) return <span className="text-muted-foreground">Sistema ou visitante</span>;
  return (
    <span className="flex min-w-0 flex-col">
      <Link href={`/admin/contas/${actor.id}` as Route} className={linkClass}>
        {actor.name}
      </Link>
      <span title={actor.email} className="cell-sub text-label-sm text-muted-foreground">{actor.email}</span>
    </span>
  );
}

export function WhereCell({ row }: { row: Pick<SecurityEventRow, "method" | "path" | "statusCode"> }) {
  if (!row.method && !row.path && row.statusCode === null) return <span className="text-muted-foreground">—</span>;
  return (
    // Breaks only at "/" (wbr), never inside a word, and keeps "· 401" together.
    <span className="tabular text-label-sm">
      {[row.method, row.path].filter(Boolean).join(" ").split("/").map((part, i) => (
        <span key={i}>
          {i > 0 ? <wbr /> : null}
          {i > 0 ? "/" : ""}
          {part}
        </span>
      ))}
      {row.statusCode !== null ? <span className="whitespace-nowrap text-muted-foreground"> · {row.statusCode}</span> : null}
    </span>
  );
}

const columns: readonly Column<SecurityEventRow>[] = [
  { key: "when", header: "Quando", cell: (r) => <span className="tabular whitespace-nowrap">{whenLabel(r.lastSeenAt)}</span> },
  { key: "severity", header: "Gravidade", cell: (r) => <SeverityBadge severity={r.severity} /> },
  {
    key: "kind",
    header: "Tipo",
    hideOnCard: true,
    cell: (r) => (
      <Link href={`/admin/seguranca/${r.id}` as Route} className={linkClass}>
        {kindLabel(r.kind)}
      </Link>
    ),
  },
  { key: "who", header: "Quem", cell: (r) => <ActorCell actor={r.actor} /> },
  { key: "where", header: "Onde", cell: (r) => <WhereCell row={r} /> },
  { key: "count", header: "Vezes", align: "right", cell: (r) => formatInteger(r.occurrences) },
];

export function EventsTable({ rows }: { rows: readonly SecurityEventRow[] }) {
  return (
    <DataTable
      caption="Eventos de segurança, do mais recente para o mais antigo"
      columns={columns}
      rows={rows}
      rowKey={(r) => r.id}
      cardTitle={(r) => (
        <Link href={`/admin/seguranca/${r.id}` as Route} className={linkClass}>
          {kindLabel(r.kind)}
        </Link>
      )}
      empty={<EmptyState icon={<ShieldCheck />} title="Nenhum evento com esses filtros" reason="Amplie o período ou limpe os filtros para ver mais eventos." />}
    />
  );
}
