import type { ReactNode } from "react";
import { cn } from "./cn";

export interface Column<Row> {
  key: string;
  header: ReactNode;
  cell: (row: Row) => ReactNode;
  /** Numbers and money are right-aligned and tabular (manual § Tabela). */
  align?: "left" | "right";
  /** Hide this column in the stacked mobile card (e.g. the avatar already shown in the title). */
  hideOnCard?: boolean;
  className?: string;
}

export interface DataTableProps<Row> {
  caption: string;
  columns: readonly Column<Row>[];
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  /** Title of each stacked card below `sm` (usually the name cell). */
  cardTitle: (row: Row) => ReactNode;
  /** Actions column rendered last on desktop and in the card footer on mobile. */
  actions?: (row: Row) => ReactNode;
  empty?: ReactNode;
}

/**
 * Server-renderable data table. Below 600px of container width it becomes a stack of <dl> cards —
 * never horizontal scroll (manual § Tabela de dados).
 */
export function DataTable<Row>({ caption, columns, rows, rowKey, cardTitle, actions, empty }: DataTableProps<Row>) {
  if (rows.length === 0 && empty) return <>{empty}</>;
  return (
    // overflow-x-auto: a wide table scrolls inside its own frame instead of clipping its last column; the page never scrolls sideways.
    <div className="@container overflow-x-auto rounded-card bg-card shadow-sm ring-1 ring-card-ring">
      <table className="hidden w-full border-collapse text-sm @[600px]:table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn("whitespace-nowrap bg-subtle px-4 py-2.5 text-left text-xs font-semibold text-subtle-foreground", c.align === "right" && "text-right")}>
                {c.header}
              </th>
            ))}
            {actions ? (
              <th scope="col" className="bg-subtle px-4 py-2.5">
                <span className="sr-only">Ações</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className="hover:bg-subtle">
              {columns.map((c) => (
                <td key={c.key} className={cn("h-13 border-t border-border px-4 py-2 align-middle [&_.tabular]:whitespace-nowrap", c.align === "right" && "tabular text-right whitespace-nowrap", c.className)}>
                  {c.cell(row)}
                </td>
              ))}
              {actions ? <td className="w-px border-t border-border px-2 text-right whitespace-nowrap">{actions(row)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>

      <ul aria-label={caption} className="flex flex-col gap-3 p-3 @[600px]:hidden">
        {rows.map((row) => (
          <li key={rowKey(row)} className="flex flex-col gap-3 rounded-card bg-card p-4 shadow-sm ring-1 ring-card-ring">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 font-semibold">{cardTitle(row)}</div>
              {actions ? actions(row) : null}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
              {columns
                .filter((c) => !c.hideOnCard)
                .map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-muted-foreground">{c.header}</dt>
                    <dd className={cn("text-right", c.align === "right" && "tabular")}>{c.cell(row)}</dd>
                  </div>
                ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
