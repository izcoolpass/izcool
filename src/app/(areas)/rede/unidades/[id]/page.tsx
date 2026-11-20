import { Camera, Ticket, TrendingUp, Users } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireActor } from "@/modules/identity";
import { activationRatio, ATTENTION, NETWORK_PERIODS, networkHref, networkSchoolDetail, networkViewQuery, PeriodLinks, SchoolStatusBadge, UnitAlertList, unitAlerts, UnitFacts, UnitMembers, UnitStaffList, TopBenefitList, UnitPartnerList } from "@/modules/tenancy";
import { decimalStringToCents, formatBrl } from "@/shared/domain/money";
import { Alert } from "@/shared/ui/alert";
import { formatInteger, formatPercent } from "@/shared/ui/format";
import { BackLink, PageHeader } from "@/shared/ui/navigation";
import { StatCard, StatGrid } from "@/shared/ui/stats";

export const metadata: Metadata = { title: "Unidade" };

/** One unit of the network, read-only (D94): counters, alerts, plan and who to contact. */
export default async function NetworkUnitPage({ params, searchParams }: PageProps<"/rede/unidades/[id]">) {
  const actor = await requireActor("rede");
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const view = networkViewQuery.parse(await searchParams);
  const unit = await networkSchoolDetail({ accountId: actor.accountId }, id.data, view.periodo);
  if (!unit) notFound();
  const span = NETWORK_PERIODS[view.periodo].label.toLowerCase();
  const alerts = unitAlerts(unit);

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={networkHref("/rede", view)}>Unidades</BackLink>
      <PageHeader title={unit.name} description={<SchoolStatusBadge status={unit.status} />} />
      {alerts.length > 0 ? (
        <Alert tone="warning" title="Pede atenção">
          <UnitAlertList alerts={alerts} />
        </Alert>
      ) : null}
      <PeriodLinks path={`/rede/unidades/${unit.id}`} view={view} />
      <StatGrid columns={4}>
        <StatCard label="Carteirinhas ativas" value={formatInteger(unit.members)} icon={<Users />} hint={`de ${formatInteger(unit.memberLimit)} do plano`} />
        <StatCard label="Ativação" value={formatPercent(activationRatio(unit))} icon={<TrendingUp />} hint={`${formatInteger(unit.activated)} já criaram a conta`} />
        <StatCard label={`Validações (${span})`} value={formatInteger(unit.redemptions)} icon={<Ticket />} hint={`Economia de ${formatBrl(decimalStringToCents(unit.savings))}`} />
        <StatCard label="Fotos na fila" value={formatInteger(unit.photosPending)} icon={<Camera />} hint={unit.stalePhotos > 0 ? `${formatInteger(unit.stalePhotos)} há mais de ${ATTENTION.stalePhotoHours} h` : "Nenhuma parada"} />
      </StatGrid>
      <UnitPartnerList partners={unit.partners} period={view.periodo} />
      <TopBenefitList benefits={unit.topBenefits} period={view.periodo} />
      <UnitMembers unit={unit} />
      <UnitFacts unit={unit} />
      <UnitStaffList staff={unit.staff} />
    </div>
  );
}
