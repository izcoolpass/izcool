import { History } from "lucide-react";
import { Card, CardHeader } from "@/shared/ui/card";
import { formatDate, formatTime } from "@/shared/ui/format";
import type { MemberEditEntry } from "../domain/member-edit";

const VIA_TITLE = { school: "Dados editados", support: "Dados editados pelo suporte", request: "Pedido de correção aprovado" } as const;

/** D128 — "Alterações": who edited this card, when, what changed (old → new) and why. The CPF is always masked. */
export function MemberEditHistoryCard({ entries }: { entries: readonly MemberEditEntry[] }) {
  return (
    <Card aria-labelledby="alteracoes">
      <CardHeader id="alteracoes" title="Alterações" description="As últimas 20 mudanças feitas neste cadastro, da mais recente para a mais antiga." />
      {entries.length === 0 ? (
        <p className="mt-4 flex items-center gap-2 text-body-md text-muted-foreground">
          <History aria-hidden className="size-4" />
          Nenhuma alteração depois do cadastro.
        </p>
      ) : (
        <ol className="mt-4 flex flex-col divide-y divide-border">
          {entries.map((e) => (
            <li key={e.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
              <p className="text-body-md">
                <span className="font-semibold">{VIA_TITLE[e.via]}</span>
                {e.requestField ? `: ${e.requestField}` : ""}
                <span className="text-muted-foreground">
                  {" "}
                  · {formatDate(e.at)} {formatTime(e.at)} · {e.author}
                </span>
              </p>
              {e.changes.length > 0 ? (
                <ul className="flex flex-col gap-1 text-body-md">
                  {e.changes.map((c) => (
                    <li key={c.label}>
                      <span className="text-muted-foreground">{c.label}: </span>
                      {c.before === null ? (
                        <span className="font-semibold">{c.after}</span>
                      ) : (
                        <>
                          <span className="text-muted-foreground line-through">{c.before}</span>
                          <span aria-hidden> → </span>
                          <span className="sr-only"> para </span>
                          <span className="font-semibold">{c.after}</span>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : null}
              {e.reason ? <p className="text-body-md text-muted-foreground">Motivo: {e.reason}</p> : null}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
