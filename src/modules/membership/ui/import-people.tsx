import { DataTable } from "@/shared/ui/data-table";
import type { ImportPerson, ImportSummary } from "../application/imports";
import type { RegistrableKind } from "../domain/member";

const n = (v: number) => v.toLocaleString("pt-BR");

function Changes({ person }: { person: ImportPerson }) {
  if (person.changes.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <ul className="flex flex-col gap-0.5">
      {person.changes.map((c) => (
        <li key={c.label}>{c.from === null && c.to === null ? `${c.label} atualizado` : `${c.label}: ${c.from ?? "—"} → ${c.to ?? "—"}`}</li>
      ))}
    </ul>
  );
}

interface ListProps {
  people: ImportPerson[];
  total: number;
  summaryText: string;
  caption: string;
  kind: RegistrableKind;
  showChanges: boolean;
}

/** Masked addresses only: the full e-mail of a guardian never reaches the browser. */
function Guardians({ person }: { person: ImportPerson }) {
  if (person.guardians.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <ul className="flex flex-col gap-0.5">
      {person.guardians.map((g) => <li key={g} className="tabular">{g}</li>)}
    </ul>
  );
}

function PeopleList({ people, total, summaryText, caption, kind, showChanges }: ListProps) {
  if (total === 0) return null;
  const hasGuardians = people.some((p) => p.guardians.length > 0);
  return (
    <details className="rounded-card bg-card p-4 shadow-sm ring-1 ring-card-ring">
      <summary className="flex min-h-11 cursor-pointer items-center text-body-md font-semibold text-brand-text">{summaryText}</summary>
      <div className="mt-3 flex flex-col gap-2">
        <DataTable
          caption={caption}
          columns={[
            { key: "name", header: "Nome", hideOnCard: true, cell: (p) => <span className="font-semibold">{p.name}</span> },
            { key: "cpf", header: "CPF", cell: (p) => <span className="tabular">{p.cpf}</span> },
            { key: "group", header: kind === "student" ? "Turma e curso" : "Cargo e setor", cell: (p) => p.group ?? "—" },
            ...(hasGuardians ? [{ key: "guardians", header: "Responsáveis", cell: (p: ImportPerson) => <Guardians person={p} /> }] : []),
            ...(showChanges ? [{ key: "changes", header: "O que muda", cell: (p: ImportPerson) => <Changes person={p} /> }] : []),
          ]}
          rows={people}
          rowKey={(p) => String(p.line)}
          cardTitle={(p) => p.name}
        />
        {total > people.length ? <p className="text-label-sm text-muted-foreground">Mostrando os primeiros {n(people.length)} de {n(total)}.</p> : null}
      </div>
    </details>
  );
}

/** Who the import creates and who it updates (with old → new), each in a collapsed block. */
export function ImportPeople({ summary, kind, applied }: { summary: ImportSummary; kind: RegistrableKind; applied: boolean }) {
  return (
    <div className="flex flex-col gap-3">
      <PeopleList people={summary.createdList} total={summary.created} kind={kind} showChanges={false} caption="Cadastros novos"
        summaryText={`Ver os ${n(summary.created)} que ${applied ? "foram criados" : "serão criados"}`} />
      <PeopleList people={summary.updatedList} total={summary.updated} kind={kind} showChanges caption="Cadastros atualizados"
        summaryText={`Ver os ${n(summary.updated)} que ${applied ? "foram atualizados" : "serão atualizados"}`} />
    </div>
  );
}
