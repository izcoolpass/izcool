import { Store, Ticket } from "lucide-react";
import { decimalStringToCents, formatBrl } from "@/shared/domain/money";
import { Badge, type BadgeTone } from "@/shared/ui/badge";
import { Card, CardHeader } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/feedback";
import { formatInteger } from "@/shared/ui/format";
import type { NetworkPartner, TopBenefit, UnitPartner } from "../application/read-models";
import { periodPhrase, type NetworkPeriod } from "../domain/network-report";
import type { PartnershipState } from "../domain/partnership-state";

const STATE: Record<PartnershipState, { text: string; tone: BadgeTone }> = {
  active: { text: "Ativa", tone: "success" },
  waiting_store: { text: "Aguardando a loja", tone: "warning" },
  paused: { text: "Pausada", tone: "warning" },
  ended: { text: "Encerrada", tone: "neutral" },
  blocked: { text: "Loja bloqueada", tone: "danger" },
};

const plural = (count: number, one: string, many: string) => `${formatInteger(count)} ${count === 1 ? one : many}`;
const use = (redemptions: number, savings: string) => `${plural(redemptions, "validação", "validações")} · ${formatBrl(decimalStringToCents(savings))} de economia`;

/** The unit's parcerias: who serves its members, and how much they were used in the period (D96). */
export function UnitPartnerList({ partners, period }: { partners: readonly UnitPartner[]; period: NetworkPeriod }) {
  return (
    <Card aria-labelledby="lojas">
      <CardHeader id="lojas" title="Lojas parceiras" description={`Uso ${periodPhrase(period)}. Só a parceria ativa deixa os membros usarem os benefícios da loja.`} />
      {partners.length === 0 ? (
        <EmptyState icon={<Store />} title="Nenhuma loja parceira ainda" reason="A coordenação da escola convida as lojas pelo painel dela." />
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-border">
          {partners.map((p) => (
            <li key={p.partnerId} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {p.tradeName} <span className="font-normal text-muted-foreground">· {p.category}</span>
                </p>
                <p className="text-body-md text-muted-foreground">
                  {plural(p.activeBenefits, "benefício ativo", "benefícios ativos")} · {use(p.redemptions, p.savings)}
                </p>
              </div>
              <Badge tone={STATE[p.state].tone}>{STATE[p.state].text}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** The unit's most validated benefícios in the period. */
export function TopBenefitList({ benefits, period }: { benefits: readonly TopBenefit[]; period: NetworkPeriod }) {
  return (
    <Card aria-labelledby="beneficios">
      <CardHeader id="beneficios" title="Benefícios mais usados" description={`Os cinco com mais validações ${periodPhrase(period)}.`} />
      {benefits.length === 0 ? (
        <EmptyState icon={<Ticket />} title="Nenhuma validação no período" reason="Os benefícios aparecem aqui assim que os membros os usarem nas lojas." />
      ) : (
        <ol className="mt-3 flex flex-col divide-y divide-border">
          {benefits.map((b, i) => (
            <li key={b.benefitId} className="flex flex-wrap items-baseline justify-between gap-3 py-3">
              <p className="min-w-0">
                <span className="tabular text-muted-foreground">{i + 1}º </span>
                <span className="font-semibold">{b.title}</span> <span className="text-muted-foreground">· {b.tradeName}</span>
              </p>
              <p className="tabular text-body-md text-muted-foreground">{use(b.redemptions, b.savings)}</p>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** Network-wide: the stores with an active parceria, most used first (top 10). Hidden when there are none. */
export function NetworkPartnerList({ partners, period }: { partners: readonly NetworkPartner[]; period: NetworkPeriod }) {
  if (partners.length === 0) return null;
  return (
    <Card aria-labelledby="lojas-rede">
      <CardHeader id="lojas-rede" title="Lojas mais usadas na rede" description={`Lojas com parceria ativa, pelo uso ${periodPhrase(period)}.`} />
      <ol className="mt-3 flex flex-col divide-y divide-border">
        {partners.map((p, i) => (
          <li key={p.partnerId} className="flex flex-wrap items-baseline justify-between gap-3 py-3">
            <p className="min-w-0">
              <span className="tabular text-muted-foreground">{i + 1}º </span>
              <span className="font-semibold">{p.tradeName}</span>{" "}
              <span className="text-muted-foreground">
                · {p.category} · {plural(p.units, "unidade", "unidades")}
              </span>
            </p>
            <p className="tabular text-body-md text-muted-foreground">{use(p.redemptions, p.savings)}</p>
          </li>
        ))}
      </ol>
    </Card>
  );
}
