import { CircleCheck, Mail, Users } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Card, CardHeader } from "@/shared/ui/card";
import type { FormState } from "@/shared/ui/form-status";
import type { GuardianRow } from "../application/ports";
import { GUARDIAN_LIMIT, GUARDIANSHIP_STATUS_LABEL, RELATIONSHIP_LABEL } from "../domain/guardianship";
import { AddGuardianDialog } from "./add-guardian-dialog";
import { RemoveGuardianDialog, ResendGuardianButton } from "./guardian-actions";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

function StatusMark({ status }: { status: GuardianRow["status"] }) {
  return status === "active" ? (
    <Badge tone="success" icon={<CircleCheck />}>{GUARDIANSHIP_STATUS_LABEL.active}</Badge>
  ) : (
    <Badge tone="info" icon={<Mail />}>{GUARDIANSHIP_STATUS_LABEL.invited}</Badge>
  );
}

/**
 * D134: "Responsáveis" on a student page, the people who may open this card from their own login.
 * The school adds (up to 2) and removes; e-mails arrive masked, and an invite link is never shown here (D71).
 */
export function GuardiansCard({ memberId, memberName, guardians, addAction, removeAction, resendAction }: {
  memberId: string;
  memberName: string;
  guardians: readonly GuardianRow[];
  addAction: Action;
  removeAction: Action;
  resendAction: Action;
}) {
  return (
    <Card aria-labelledby="responsaveis">
      <CardHeader
        id="responsaveis"
        title="Responsáveis"
        description="Quem pode abrir a carteirinha de um menor de idade pelo próprio login. Vale até os 18 anos do aluno."
        {...(guardians.length < GUARDIAN_LIMIT ? { action: <AddGuardianDialog memberId={memberId} memberName={memberName} action={addAction} /> } : {})}
      />
      {guardians.length === 0 ? (
        <p className="flex items-center gap-2 text-body-md text-muted-foreground">
          <Users aria-hidden className="size-4" />
          Nenhum responsável vinculado.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {guardians.map((g) => (
            <li key={g.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">{g.guardianName}</p>
                <p className="text-body-md text-muted-foreground">
                  {RELATIONSHIP_LABEL[g.relationship]} · {g.maskedEmail}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusMark status={g.status} />
                {g.status === "invited" ? <ResendGuardianButton guardianshipId={g.id} action={resendAction} /> : null}
                <RemoveGuardianDialog guardianshipId={g.id} guardianName={g.guardianName} action={removeAction} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
