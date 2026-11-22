import type { Route } from "next";
import type { AuditFilters, FilterOptions } from "@/modules/security";
import { TextField } from "@/shared/ui/text-field";
import { FilterForm, PeriodFields, ScopeFields } from "../../_filters/filter-fields";

export function AuditFiltersForm({ filters, options }: { filters: AuditFilters; options: FilterOptions }) {
  return (
    <FilterForm label="Filtrar a auditoria" resetHref={"/admin/auditoria" as Route}>
      <TextField name="action" label="Ação" description="Começa com, por exemplo account.email_change" defaultValue={filters.action ?? ""} optional />
      <TextField name="entity" label="Registro" description="Por exemplo account, member, school" defaultValue={filters.entity ?? ""} optional />
      <TextField name="entityId" label="Identificador do registro" defaultValue={filters.entityId ?? ""} optional />
      <PeriodFields period={filters.period} from={filters.from} to={filters.to} />
      <ScopeFields options={options} account={filters.accountEmail} schoolId={filters.schoolId} partnerId={filters.partnerId} />
    </FilterForm>
  );
}
