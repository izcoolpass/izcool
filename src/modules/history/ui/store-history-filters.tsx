import { Download } from "lucide-react";
import { buttonVariants } from "@/shared/ui/button-variants";
import { cn } from "@/shared/ui/cn";
import { SelectField } from "@/shared/ui/select-field";
import { TextField } from "@/shared/ui/text-field";
import { MAX_RANGE_DAYS } from "../domain/period";
import { USE_STATUS_LABEL, type UseStatus } from "../domain/types";

const STATUS_OPTIONS = [{ value: "", label: "Todas" }, ...(Object.keys(USE_STATUS_LABEL) as UseStatus[]).map((value) => ({ value, label: USE_STATUS_LABEL[value] }))];

/**
 * Range and status as a plain GET form: it works without JavaScript and the filter is the URL.
 * The spreadsheet link is a plain anchor, not a prefetching <Link>, so only a click downloads (and counts).
 */
export function StoreHistoryFilters({ from, to, status, exportHref }: { from: string; to: string; status: UseStatus | undefined; exportHref: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <form method="get" role="search" aria-label="Filtrar o histórico" className="flex flex-wrap items-end gap-3">
        <TextField name="de" type="date" label="De" defaultValue={from} className="w-44" />
        <TextField name="ate" type="date" label="Até" defaultValue={to} className="w-44" />
        <SelectField name="situacao" label="Situação" defaultValue={status ?? ""} options={STATUS_OPTIONS} className="w-44" />
        <button type="submit" className={buttonVariants({ variant: "primary" })}>
          Filtrar
        </button>
        <a href={exportHref} className={cn(buttonVariants({ variant: "outline" }), "ml-auto")}>
          <Download aria-hidden />
          Exportar CSV
        </a>
      </form>
      <p className="text-label-sm text-muted-foreground">O período vai até {MAX_RANGE_DAYS} dias.</p>
    </div>
  );
}
