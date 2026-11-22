import { Search } from "lucide-react";
import type { Route } from "next";
import type { ReactNode } from "react";
import type { FilterOptions, Period } from "@/modules/security";
import { Button } from "@/shared/ui/button";
import { ButtonLink } from "@/shared/ui/button-link";
import { SelectField } from "@/shared/ui/select-field";
import { TextField } from "@/shared/ui/text-field";
import { formatDate, formatTime } from "@/shared/ui/format";

/** "21/11/2026 14:32" in America/Sao_Paulo. */
export const whenLabel = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

const PERIOD_OPTIONS: ReadonlyArray<{ value: Period; label: string }> = [
  { value: "24h", label: "Últimas 24 h" },
  { value: "7d", label: "Últimos 7 dias" },
  { value: "30d", label: "Últimos 30 dias" },
  { value: "custom", label: "Datas escolhidas" },
  { value: "all", label: "Todo o período" },
];

/** A plain GET form: the filters live in the URL, so a filtered view is a link you can share. */
export function FilterForm({ label, resetHref, children }: { label: string; resetHref: Route; children: ReactNode }) {
  return (
    <form method="get" role="search" aria-label={label} className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-card-ring">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit">
          <Search aria-hidden />
          Filtrar
        </Button>
        <ButtonLink href={resetHref} variant="ghost">
          Limpar filtros
        </ButtonLink>
      </div>
    </form>
  );
}

export function PeriodFields({ period, from, to }: { period: Period; from: string | null; to: string | null }) {
  return (
    <>
      <SelectField name="period" label="Período" defaultValue={period} options={PERIOD_OPTIONS} />
      <TextField name="from" type="date" label="De" description="Vale com “Datas escolhidas”" defaultValue={from ?? ""} optional />
      <TextField name="to" type="date" label="Até" defaultValue={to ?? ""} optional />
    </>
  );
}

export function ScopeFields({ options, account, schoolId, partnerId }: { options: FilterOptions; account: string | null; schoolId: string | null; partnerId: string | null }) {
  return (
    <>
      <TextField name="account" type="email" label="E-mail da conta" defaultValue={account ?? ""} optional />
      <SelectField
        name="school"
        label="Escola"
        defaultValue={schoolId ?? ""}
        options={[{ value: "", label: "Todas" }, ...options.schools.map((s) => ({ value: s.id, label: s.name }))]}
      />
      <SelectField
        name="partner"
        label="Loja"
        defaultValue={partnerId ?? ""}
        options={[{ value: "", label: "Todas" }, ...options.partners.map((p) => ({ value: p.id, label: p.name }))]}
      />
    </>
  );
}
