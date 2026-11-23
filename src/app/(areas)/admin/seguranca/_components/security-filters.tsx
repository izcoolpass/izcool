import type { Route } from "next";
import { KIND_FILTER_OPTIONS, SEVERITY_LABEL, SEVERITIES, type FilterOptions, type SecurityFilters } from "@/modules/security";
import { SelectField } from "@/shared/ui/select-field";
import { TextField } from "@/shared/ui/text-field";
import { FilterForm, PeriodFields, scopeSummary, ScopeFields } from "../../_filters/filter-fields";

export function SecurityFiltersForm({ filters, options }: { filters: SecurityFilters; options: FilterOptions }) {
  // A kind typed into a shared link that is not in the list still shows up as the selected option.
  const known = KIND_FILTER_OPTIONS.some((k) => k.value === filters.kind);
  const kinds = [{ value: "", label: "Todos" }, ...(filters.kind && !known ? [{ value: filters.kind, label: filters.kind }] : []), ...KIND_FILTER_OPTIONS];
  const summary = [
    ...scopeSummary(filters, "7d", options).slice(0, 1),
    { text: `Gravidade: ${filters.severity ? SEVERITY_LABEL[filters.severity].label : "Todas"}`, active: filters.severity !== null, always: true },
    { text: `Tipo: ${kinds.find((k) => k.value === (filters.kind ?? ""))?.label ?? "Todos"}`, active: filters.kind !== null },
    ...scopeSummary(filters, "7d", options).slice(1),
    { text: `Código: ${filters.code ?? ""}`, active: filters.code !== null },
  ];
  return (
    <FilterForm label="Filtrar eventos de segurança" resetHref={"/admin/seguranca" as Route} summary={summary}>
      <SelectField
        name="severity"
        label="Gravidade"
        defaultValue={filters.severity ?? ""}
        options={[{ value: "", label: "Todas" }, ...SEVERITIES.map((s) => ({ value: s, label: SEVERITY_LABEL[s].label }))]}
      />
      <SelectField name="kind" label="Tipo" defaultValue={filters.kind ?? ""} options={kinds} />
      <PeriodFields period={filters.period} from={filters.from} to={filters.to} />
      <ScopeFields options={options} account={filters.accountEmail} schoolId={filters.schoolId} partnerId={filters.partnerId} />
      <TextField name="code" label="Código do erro" description="O código que a pessoa viu na tela de erro" defaultValue={filters.code ?? ""} optional />
    </FilterForm>
  );
}
