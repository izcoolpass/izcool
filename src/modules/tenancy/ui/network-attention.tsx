import { Camera, TrendingDown, Users } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert } from "@/shared/ui/alert";
import { Card, CardHeader } from "@/shared/ui/card";
import { formatInteger, formatPercent } from "@/shared/ui/format";
import type { NetworkSchool } from "../application/read-models";
import { ATTENTION, unitAlerts, type UnitAlert } from "../domain/network-health";

const ICON: Record<UnitAlert["kind"], ReactNode> = {
  stale_photos: <Camera aria-hidden />,
  capacity: <Users aria-hidden />,
  low_activation: <TrendingDown aria-hidden />,
};

export function unitAlertText(a: UnitAlert): string {
  switch (a.kind) {
    case "stale_photos":
      return `${formatInteger(a.count)} foto(s) esperando aprovação há mais de ${ATTENTION.stalePhotoHours} h`;
    case "capacity":
      return `${formatInteger(a.members)} de ${formatInteger(a.memberLimit)} carteirinhas do plano em uso`;
    case "low_activation":
      return `Só ${formatPercent(a.ratio)} das carteirinhas ativas já viraram conta`;
  }
}

/** Each alert as icon + text (never color alone). */
export function UnitAlertList({ alerts }: { alerts: readonly UnitAlert[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {alerts.map((a) => (
        <li key={a.kind} className="flex items-start gap-2 text-body-md text-warning [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0">
          {ICON[a.kind]}
          <span className="text-foreground">{unitAlertText(a)}</span>
        </li>
      ))}
    </ul>
  );
}

const CRITERIA = `Fotos esperando há mais de ${ATTENTION.stalePhotoHours} h, unidades com ${formatPercent(ATTENTION.capacityRatio)} ou mais do limite do plano e ativação abaixo de ${formatPercent(ATTENTION.minActivation)} depois de ${ATTENTION.activationGraceDays} dias.`;

/** Top of the network panel: the units that need someone to act, each linking to its page. */
export function NetworkAttention({ schools }: { schools: readonly NetworkSchool[] }) {
  const flagged = schools.map((s) => ({ school: s, alerts: unitAlerts(s) })).filter((u) => u.alerts.length > 0);
  if (schools.length === 0) return null;
  if (flagged.length === 0) {
    return (
      <Alert tone="success" title="Nada pede atenção agora">
        {CRITERIA}
      </Alert>
    );
  }
  return (
    <Card aria-labelledby="atencao">
      <CardHeader id="atencao" title={`Pede atenção (${formatInteger(flagged.length)})`} description={CRITERIA} />
      <ul className="mt-3 flex flex-col divide-y divide-border">
        {flagged.map(({ school, alerts }) => (
          <li key={school.id} className="flex flex-col gap-2 py-3">
            <Link href={`/rede/unidades/${school.id}` as Route} className="font-semibold text-brand-text underline-offset-2 hover:underline">
              {school.name}
            </Link>
            <UnitAlertList alerts={alerts} />
          </li>
        ))}
      </ul>
    </Card>
  );
}
