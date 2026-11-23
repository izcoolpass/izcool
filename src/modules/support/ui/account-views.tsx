import type { Route } from "next";
import Link from "next/link";
import { Badge, STATUS_LABEL, type BadgeTone } from "@/shared/ui/badge";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { formatDate, formatTime } from "@/shared/ui/format";
import type { AccountSummary } from "../application/ports";
import { ACCOUNT_STATUS_LABEL, ROLE_LABEL, type AccountStatus } from "../domain/support";

/** Same tones as STATUS_LABEL (the product-wide status table), so a suspended account reads the same everywhere. */
const TONE: Record<AccountStatus, BadgeTone> = { active: STATUS_LABEL.active.tone, invited: STATUS_LABEL.invited.tone, suspended: STATUS_LABEL.suspended.tone };

/** Color + icon + text, like every status in the product. */
export function AccountStatusBadge({ status }: { status: AccountStatus }) {
  return <Badge tone={TONE[status]}>{ACCOUNT_STATUS_LABEL[status]}</Badge>;
}

export function formatWhen(value: string | null): string {
  return value ? `${formatDate(value)}, ${formatTime(value)}` : "—";
}

export function rolesSummary(roles: readonly string[], memberCount: number): string {
  const parts = roles.map((r) => ROLE_LABEL[r] ?? r);
  if (memberCount > 0) parts.push(memberCount === 1 ? "1 carteirinha" : `${memberCount} carteirinhas`);
  return parts.length > 0 ? parts.join(", ") : "Sem perfil";
}

const columns: readonly Column<AccountSummary>[] = [
  {
    key: "name", header: "Nome", hideOnCard: true,
    cell: (a) => (
      <Link href={`/admin/contas/${a.id}` as Route} className="font-semibold text-foreground no-underline hover:underline">
        {a.fullName}
      </Link>
    ),
  },
  { key: "email", header: "E-mail", cell: (a) => <span className="break-all">{a.email}</span> },
  { key: "status", header: "Situação", cell: (a) => <AccountStatusBadge status={a.status} /> },
  { key: "roles", header: "Perfis", cell: (a) => rolesSummary(a.roles, a.memberCount) },
  { key: "created", header: "Criada em", cell: (a) => <span className="tabular whitespace-nowrap">{formatDate(a.createdAt)}</span> },
];

export function AccountResults({ rows, empty, caption = "Contas encontradas" }: { rows: readonly AccountSummary[]; empty: React.ReactNode; caption?: string }) {
  return (
    <DataTable
      caption={caption}
      columns={columns}
      rows={rows}
      rowKey={(a) => a.id}
      cardTitle={(a) => (
        <Link href={`/admin/contas/${a.id}` as Route} className="text-foreground no-underline">
          {a.fullName}
        </Link>
      )}
      empty={empty}
    />
  );
}
