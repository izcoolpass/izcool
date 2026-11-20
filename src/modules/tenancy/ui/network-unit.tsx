import { Mail } from "lucide-react";
import { formatBrPhone } from "@/shared/domain/phone";
import { Badge } from "@/shared/ui/badge";
import { Card, CardHeader } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/feedback";
import { formatDate, formatInteger } from "@/shared/ui/format";
import { Meter } from "@/shared/ui/stats";
import type { NetworkSchoolDetail, NetworkStaffContact } from "../application/read-models";
import { ATTENTION } from "../domain/network-health";

/** Cards in use against the plan, split by kind. */
export function UnitMembers({ unit }: { unit: NetworkSchoolDetail }) {
  const near = unit.memberLimit > 0 && unit.members >= unit.memberLimit * ATTENTION.capacityRatio;
  return (
    <Card aria-labelledby="carteirinhas">
      <CardHeader
        id="carteirinhas"
        title="Carteirinhas ativas"
        description={`${formatInteger(unit.members)} de ${formatInteger(unit.memberLimit)} do plano · ${formatInteger(unit.students)} alunos e ${formatInteger(unit.employees)} funcionários`}
      />
      <div className="mt-3">
        <Meter label="Carteirinhas ativas da unidade" value={unit.members} max={unit.memberLimit} tone={near ? "warning" : "brand"} />
      </div>
    </Card>
  );
}

export function UnitFacts({ unit }: { unit: NetworkSchoolDetail }) {
  const rows: Array<[string, string]> = [
    ["Rede", unit.networkName],
    ["Plano", unit.planName],
    ["Cidade", unit.city ? `${unit.city}${unit.state ? `, ${unit.state}` : ""}` : "—"],
    ["WhatsApp da secretaria", unit.whatsapp ? formatBrPhone(unit.whatsapp) : "—"],
    ["Na plataforma desde", formatDate(unit.createdAt)],
  ];
  return (
    <Card aria-labelledby="dados">
      <CardHeader id="dados" title="Dados da unidade" />
      <dl className="mt-4 grid gap-3 text-body-md sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

const ACCOUNT: Record<NetworkStaffContact["accountStatus"], { text: string; tone: "success" | "warning" | "danger" }> = {
  active: { text: "Conta ativa", tone: "success" },
  invited: { text: "Convite pendente", tone: "warning" },
  suspended: { text: "Conta suspensa", tone: "danger" },
};

/** Who runs the unit, to contact them. Read-only: invites and changes stay with the platform. */
export function UnitStaffList({ staff }: { staff: readonly NetworkStaffContact[] }) {
  return (
    <Card aria-labelledby="equipe">
      <CardHeader id="equipe" title="Coordenação e secretaria" description="Para falar com a unidade. Quem entra ou sai da equipe é definido pela escola e pela plataforma." />
      {staff.length === 0 ? (
        <EmptyState icon={<Mail />} title="Ninguém na equipe ainda" reason="A coordenação aparece aqui depois que a plataforma cadastra a escola." />
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-border">
          {staff.map((m) => (
            <li key={m.accountId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {m.fullName} <span className="font-normal text-muted-foreground">· {m.role === "school_admin" ? "Coordenação" : "Secretaria"}</span>
                </p>
                <p className="truncate text-body-md">
                  <a href={`mailto:${m.email}`} className="text-brand-text underline-offset-2 hover:underline">
                    {m.email}
                  </a>
                </p>
              </div>
              <Badge tone={ACCOUNT[m.accountStatus].tone}>{ACCOUNT[m.accountStatus].text}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
