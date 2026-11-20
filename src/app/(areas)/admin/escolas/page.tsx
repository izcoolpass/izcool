import { Building2, Plus } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { requireActor } from "@/modules/identity";
import { listSchools, listSchoolsQuery, PAGE_SIZE, SCHOOL_STATUS_LABEL, SchoolStatusBadge, type SchoolRow } from "@/modules/tenancy";
import { ButtonLink } from "@/shared/ui/button-link";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/feedback";
import { FilterBar } from "@/shared/ui/filter-bar";
import { formatInteger } from "@/shared/ui/format";
import { PageHeader, Pagination } from "@/shared/ui/navigation";
import { Meter, StatCard, StatGrid } from "@/shared/ui/stats";

export const metadata: Metadata = { title: "Escolas" };

const columns: readonly Column<SchoolRow>[] = [
  {
    key: "name",
    header: "Escola",
    hideOnCard: true,
    cell: (s) => (
      <Link href={`/admin/escolas/${s.id}` as Route} className="font-semibold text-foreground no-underline hover:underline">
        {s.name}
      </Link>
    ),
  },
  { key: "city", header: "Cidade", cell: (s) => (s.city ? `${s.city}${s.state ? `, ${s.state}` : ""}` : "—") },
  { key: "prefix", header: "Prefixo", cell: (s) => <span className="tabular font-semibold">{s.prefix}</span> },
  { key: "network", header: "Rede", cell: (s) => s.networkName ?? "Independente" },
  {
    key: "members",
    header: "Membros",
    cell: (s) => (
      <div className="flex min-w-32 flex-col gap-1">
        <span className="tabular text-xs">
          {formatInteger(s.members)} / {formatInteger(s.memberLimit)}
        </span>
        <Meter label={`Membros de ${s.name}`} value={s.members} max={s.memberLimit} tone={s.members >= s.memberLimit * 0.9 ? "warning" : "brand"} />
      </div>
    ),
  },
  { key: "status", header: "Situação", cell: (s) => <SchoolStatusBadge status={s.status} /> },
];

/** Stitch 2 — every tenant, filtered and paginated in SQL. */
export default async function SchoolsPage({ searchParams }: PageProps<"/admin/escolas">) {
  const actor = await requireActor("admin");
  const parsed = listSchoolsQuery.safeParse(await searchParams);
  const query = parsed.success ? parsed.data : listSchoolsQuery.parse({});
  const page = await listSchools({ accountId: actor.accountId }, query);
  const filtered = query.q !== "" || query.status !== "";
  const hrefFor = (p: number) => `/admin/escolas?${new URLSearchParams({ q: query.q, status: query.status, page: String(p) })}` as Route;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Escolas"
        description="Cada escola é um cliente isolado. Cadastrar uma já convida o primeiro coordenador."
        actions={
          <ButtonLink href="/admin/escolas/nova">
            <Plus aria-hidden />
            Cadastrar escola
          </ButtonLink>
        }
      />
      <StatGrid columns={3}>
        <StatCard label="Escolas" value={formatInteger(page.counts.total)} hint={`${formatInteger(page.counts.active)} ativas · ${formatInteger(page.counts.trial)} em teste`} />
        <StatCard label="Membros ativos" value={formatInteger(page.counts.members)} />
        <StatCard label="Capacidade contratada" value={formatInteger(page.counts.capacity)} hint="Soma dos limites das escolas ativas e em teste" />
      </StatGrid>
      <FilterBar q={query.q} status={query.status} searchLabel="Buscar por nome, cidade ou identificador" statuses={Object.entries(SCHOOL_STATUS_LABEL).map(([value, label]) => ({ value, label }))} />
      <DataTable
        caption="Escolas cadastradas"
        columns={columns}
        rows={page.rows}
        rowKey={(s) => s.id}
        cardTitle={(s) => (
          <Link href={`/admin/escolas/${s.id}` as Route} className="text-foreground no-underline">
            {s.name}
          </Link>
        )}
        empty={
          <EmptyState
            icon={<Building2 />}
            title={filtered ? "Nenhuma escola com esses filtros" : "Nenhuma escola cadastrada ainda"}
            reason={filtered ? "Tente outro nome ou escolha “Todas” em Situação, nos filtros acima." : "Cadastre a primeira escola: o coordenador recebe o convite por e-mail."}
            action={filtered ? undefined : <ButtonLink href="/admin/escolas/nova">Cadastrar escola</ButtonLink>}
          />
        }
      />
      <Pagination page={query.page} pageCount={Math.ceil(page.total / PAGE_SIZE)} total={page.total} hrefFor={hrefFor} noun="escolas" />
    </div>
  );
}
