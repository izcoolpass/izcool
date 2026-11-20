import { Building2, Camera, Download, Ticket, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireActor } from "@/modules/identity";
import {
  NETWORK_PERIODS,
  NetworkAttention,
  NetworkPartnerList,
  networkHref,
  networkSchools,
  networkViewQuery,
  PeriodLinks,
  PrintButton,
  SchoolStatusBadge,
  UnitComparison,
  type NetworkSchool,
  type NetworkView,
} from "@/modules/tenancy";
import { brand } from "@/shared/config/brand";
import { decimalStringToCents, formatBrl } from "@/shared/domain/money";
import { ButtonLink } from "@/shared/ui/button-link";
import { DataTable, type Column } from "@/shared/ui/data-table";
import { EmptyState } from "@/shared/ui/feedback";
import { formatInteger, formatPercent } from "@/shared/ui/format";
import { PageHeader } from "@/shared/ui/navigation";
import { StatCard, StatGrid } from "@/shared/ui/stats";

export const metadata: Metadata = { title: "Minhas unidades" };

function UnitLink({ school, view }: { school: NetworkSchool; view: NetworkView }) {
  return (
    <Link href={networkHref(`/rede/unidades/${school.id}`, view)} className="font-semibold text-brand-text underline-offset-2 hover:underline">
      {school.name}
    </Link>
  );
}

function columnsFor(view: NetworkView): readonly Column<NetworkSchool>[] {
  const span = NETWORK_PERIODS[view.periodo].label.toLowerCase();
  return [
    { key: "name", header: "Unidade", hideOnCard: true, cell: (s) => <UnitLink school={s} view={view} /> },
    { key: "city", header: "Cidade", cell: (s) => (s.city ? `${s.city}${s.state ? `, ${s.state}` : ""}` : "—") },
    { key: "members", header: "Membros", align: "right", cell: (s) => `${formatInteger(s.members)} / ${formatInteger(s.memberLimit)}` },
    { key: "activation", header: "Ativação", align: "right", cell: (s) => formatPercent(s.members > 0 ? s.activated / s.members : 0) },
    { key: "redemptions", header: `Validações (${span})`, align: "right", cell: (s) => formatInteger(s.redemptions) },
    { key: "savings", header: `Economia (${span})`, align: "right", cell: (s) => formatBrl(decimalStringToCents(s.savings)) },
    { key: "photos", header: "Fotos na fila", align: "right", cell: (s) => formatInteger(s.photosPending) },
    { key: "status", header: "Situação", cell: (s) => <SchoolStatusBadge status={s.status} /> },
  ];
}

/**
 * Stitch 8 — read-only consolidated view of the network's units (RLS: administered networks only).
 * Each unit opens its page; period, comparison and the CSV/print report follow the URL (D94).
 */
export default async function NetworkPage({ searchParams }: PageProps<"/rede">) {
  const actor = await requireActor("rede");
  const view = networkViewQuery.parse(await searchParams);
  const { networks, schools, partners } = await networkSchools({ accountId: actor.accountId }, view.periodo);
  const sum = (pick: (s: NetworkSchool) => number) => schools.reduce((acc, s) => acc + pick(s), 0);
  const savings = schools.reduce((acc, s) => acc + decimalStringToCents(s.savings), 0);
  const span = NETWORK_PERIODS[view.periodo].label.toLowerCase();

  return (
    <div className="print-sheet flex flex-col gap-6">
      <PageHeader
        title="Minhas unidades"
        description={networks.length ? networks.join(" · ") : "Rede de escolas"}
        actions={
          schools.length > 0 ? (
            <div className="flex flex-wrap gap-2 print:hidden">
              <ButtonLink href={`/rede/relatorio?periodo=${view.periodo}`} variant="secondary" prefetch={false}>
                <Download aria-hidden />
                Baixar planilha (CSV)
              </ButtonLink>
              <PrintButton />
            </div>
          ) : null
        }
      />
      <NetworkAttention schools={schools} />
      <PeriodLinks path="/rede" view={view} />
      <StatGrid columns={4}>
        <StatCard label="Unidades" value={formatInteger(schools.length)} icon={<Building2 />} />
        <StatCard label="Membros ativos" value={formatInteger(sum((s) => s.members))} icon={<Users />} />
        <StatCard label={`Validações (${span})`} value={formatInteger(sum((s) => s.redemptions))} icon={<Ticket />} hint={`Economia de ${formatBrl(savings)}`} />
        <StatCard label="Fotos na fila" value={formatInteger(sum((s) => s.photosPending))} icon={<Camera />} />
      </StatGrid>
      <UnitComparison schools={schools} view={view} />
      <NetworkPartnerList partners={partners} period={view.periodo} />
      <DataTable
        caption="Unidades da rede"
        columns={columnsFor(view)}
        rows={schools}
        rowKey={(s) => s.id}
        cardTitle={(s) => <UnitLink school={s} view={view} />}
        empty={<EmptyState icon={<Building2 />} title="Nenhuma unidade na rede ainda" reason={`As escolas entram na rede quando a administração do ${brand.name} as cadastra vinculadas a ela.`} />}
      />
    </div>
  );
}
