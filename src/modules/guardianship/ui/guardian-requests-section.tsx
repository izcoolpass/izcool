import { UserCheck } from "lucide-react";
import { Card } from "@/shared/ui/card";
import type { FormState } from "@/shared/ui/form-status";
import { formatDateTimeShort } from "@/shared/ui/format";
import type { PendingGuardianRequest } from "../application/guardian-request-ports";
import { RELATIONSHIP_LABEL } from "../domain/guardianship";
import { GuardianRequestReview } from "./guardian-request-review";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** D136 — "Pedidos de responsável" on the school's Solicitações, oldest first. Nothing renders when none wait. */
export function GuardianRequestsSection({ requests, action }: { requests: readonly PendingGuardianRequest[]; action: Action }) {
  if (requests.length === 0) return null;
  return (
    <section aria-labelledby="pedidos-responsavel" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="pedidos-responsavel" className="text-title-md">Pedidos de responsável</h2>
        <p className="text-body-md text-muted-foreground">Pessoas que já têm login e dizem ser responsáveis por um aluno menor de idade. Aprovar libera a carteirinha do aluno para elas na hora.</p>
      </div>
      <ul aria-label="Pedidos de responsável aguardando decisão" className="flex flex-col gap-4">
        {requests.map((r) => (
          <li key={r.id}>
            <Card as="article" aria-label={`${r.requesterName} pede para ser responsável por ${r.studentName}`} className="@container">
              <div className="grid gap-5 @[760px]:grid-cols-[minmax(0,1fr)_16rem] @[760px]:items-center @[760px]:gap-8">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <p className="flex items-center gap-2 font-semibold"><UserCheck aria-hidden className="size-4 shrink-0" />{r.requesterName}</p>
                  <p className="tabular text-label-sm text-muted-foreground">{r.maskedEmail} · {RELATIONSHIP_LABEL[r.relationship]}</p>
                  <p className="text-body-md">Aluno: <span className="font-semibold">{r.studentName}</span> <span className="tabular text-label-sm text-muted-foreground">({r.memberCode})</span></p>
                  <p className="tabular text-label-sm text-muted-foreground">Pedido em {formatDateTimeShort(r.createdAt)}</p>
                  {r.ownHousehold ? <p className="text-label-sm text-muted-foreground">Envolve a sua própria família: outra pessoa da escola decide este pedido.</p> : null}
                </div>
                <GuardianRequestReview requestId={r.id} summary={`${r.requesterName} → ${r.studentName}`} action={action} disabled={r.ownHousehold} />
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
