import { formatDateTimeShort } from "@/shared/ui/format";
import type { FormState } from "@/shared/ui/form-status";
import { ownGuardianRequests } from "../application/guardian-requests";
import { RELATIONSHIP_LABEL } from "../domain/guardianship";
import { guardianRequestDeps } from "../infrastructure/guardian-request-wiring";
import { CancelGuardianRequestButton } from "./cancel-guardian-request-button";
import { GuardianClaimForm } from "./guardian-claim-form";
import { GuardianRequestStatus } from "./guardian-request-status";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** D136 — "Sou responsável por um aluno": the form and the account's requests of the last 90 days. */
export async function GuardianClaim({ accountId, claim, cancel }: { accountId: string; claim: Action; cancel: Action }) {
  const requests = await ownGuardianRequests(guardianRequestDeps(), accountId);
  return (
    <div className="flex flex-col gap-6">
      <GuardianClaimForm action={claim} />
      {requests.length > 0 ? (
        <section aria-labelledby="meus-pedidos" className="flex flex-col gap-2">
          <h3 id="meus-pedidos" className="text-label-md text-subtle-foreground">Seus pedidos dos últimos 90 dias</h3>
          <ul className="flex flex-col divide-y divide-border">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 py-3">
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{r.childFirstName} · {r.schoolName}</span>
                  <GuardianRequestStatus status={r.status} />
                </span>
                <span className="tabular text-label-sm text-muted-foreground">{RELATIONSHIP_LABEL[r.relationship]} · pedido em {formatDateTimeShort(r.createdAt)}</span>
                {r.status === "rejected" && r.reason ? <span className="text-body-md">Resposta da escola: {r.reason}</span> : null}
                {r.status === "pending" ? <CancelGuardianRequestButton requestId={r.id} action={cancel} /> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
