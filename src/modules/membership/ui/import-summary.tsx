import { brand } from "@/shared/config/brand";
import { Alert } from "@/shared/ui/alert";
import { DataTable } from "@/shared/ui/data-table";
import { StatCard, StatGrid } from "@/shared/ui/stats";
import type { ImportSummary } from "../application/imports";
import { IMPORT_FIELDS } from "../domain/csv";
import type { RegistrableKind } from "../domain/member";

const n = (v: number) => v.toLocaleString("pt-BR");

const BLOCKED: Record<NonNullable<ImportSummary["blocked"]>, { title: string; text: string }> = {
  over_limit: { title: "Passaria do limite do plano", text: `Com esta planilha a escola ficaria acima do limite de membros ativos. Encerre vínculos antigos ou fale com o ${brand.name}.` },
  errors_in_full_sync: { title: "A sincronização total não roda com erros", text: "Corrija as linhas abaixo e gere a prévia de novo, ou use “atualizar e incluir”, que importa o resto e ignora as linhas com erro." },
  nothing_to_do: { title: "Nada a importar", text: "Todos os cadastros desta planilha já estão iguais no sistema." },
};

/** US3.3 summary: every count, the lines with errors, and who a full sync would suspend. */
export function ImportSummaryView({ summary, kind, applied, suspendedHref }: { summary: ImportSummary; kind: RegistrableKind; applied: boolean; suspendedHref: string }) {
  const label = (field: string | null) => IMPORT_FIELDS[kind].find((f) => f.key === field)?.label ?? "Linha";
  return (
    <div className="flex flex-col gap-4">
      {summary.blocked && !applied ? <Alert tone="danger" title={BLOCKED[summary.blocked].title}>{BLOCKED[summary.blocked].text}</Alert> : null}
      <StatGrid columns={4}>
        <StatCard label={applied ? "Criados" : "Serão criados"} value={n(summary.created)} />
        <StatCard label={applied ? "Atualizados" : "Serão atualizados"} value={n(summary.updated)} hint={`${n(summary.unchanged)} já estavam iguais`} />
        <StatCard label="Suspensos na planilha" value={n(summary.suspendedInFile)} hint="Continuam suspensos" />
        <StatCard label="Com erro" value={n(summary.failed)} hint={`de ${n(summary.total)} linhas`} />
      </StatGrid>
      {summary.suspendedInFile > 0 ? (
        <Alert tone="warning" title={`${n(summary.suspendedInFile)} ${summary.suspendedInFile === 1 ? "cadastro suspenso continua" : "cadastros suspensos continuam"} suspenso${summary.suspendedInFile === 1 ? "" : "s"}`}>
          A importação nunca reativa ninguém.{" "}
          {summary.suspendedUpdated > 0 ? `${n(summary.suspendedUpdated)} ${applied ? "tiveram" : "terão"} os dados atualizados, sem mudar a situação. ` : "Os dados deles não foram alterados. "}
          Se algum deve voltar, reative manualmente na ficha: {summary.suspendedInFileSample.join(", ")}
          {summary.suspendedInFile > summary.suspendedInFileSample.length ? ` e mais ${n(summary.suspendedInFile - summary.suspendedInFileSample.length)}` : ""}.{" "}
          <a href={suspendedHref} className="font-semibold text-brand-text underline underline-offset-2">Ver os suspensos</a>
        </Alert>
      ) : null}
      {summary.closed > 0 ? (
        <Alert tone="info" title={`${n(summary.closed)} ${summary.closed === 1 ? "cadastro encerrado ficou" : "cadastros encerrados ficaram"} como estava`}>
          Matrícula cancelada, formado ou desligado não volta por importação.
        </Alert>
      ) : null}
      {summary.suspended > 0 ? (
        <Alert tone="warning" title={`${n(summary.suspended)} ${summary.suspended === 1 ? "aluno" : "alunos"} fora da planilha ${applied ? (summary.suspended === 1 ? "foi suspenso" : "foram suspensos") : (summary.suspended === 1 ? "será suspenso" : "serão suspensos")}`}>
          Os dependentes acompanham. {summary.suspendedSample.join(", ")}
          {summary.suspended > summary.suspendedSample.length ? ` e mais ${n(summary.suspended - summary.suspendedSample.length)}.` : "."}
        </Alert>
      ) : null}
      <p className="text-body-md text-muted-foreground">
        Depois da importação: {n(summary.activeAfter)} de {n(summary.memberLimit)} membros ativos no plano.
      </p>
      {summary.errors.length > 0 ? (
        <div className="flex flex-col gap-2">
          <DataTable
            caption="Linhas com erro"
            columns={[
              { key: "line", header: "Linha", hideOnCard: true, cell: (e) => <span className="tabular font-semibold">{e.line}</span> },
              { key: "field", header: "Campo", cell: (e) => label(e.field) },
              { key: "message", header: "O que corrigir", cell: (e) => e.message },
            ]}
            rows={summary.errors}
            rowKey={(e) => `${e.line}-${e.field}`}
            cardTitle={(e) => `Linha ${e.line}`}
          />
          {summary.errorsTruncated ? <p className="text-label-sm text-muted-foreground">Mostrando as primeiras 200 linhas com erro.</p> : null}
        </div>
      ) : null}
    </div>
  );
}
