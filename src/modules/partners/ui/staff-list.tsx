import { UserRound } from "lucide-react";
import { Badge } from "@/shared/ui/badge";
import { Card, CardHeader } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/feedback";
import type { FormState } from "@/shared/ui/form-status";
import type { LocationView, StaffView } from "../application/read-models";
import { StaffDialog } from "./staff-dialogs";
import { StaffRowActions } from "./staff-row-actions";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

export function StaffList({ staff, locations, actions }: { staff: readonly StaffView[]; locations: readonly LocationView[]; actions: { save: Action; pin: Action; status: Action } }) {
  return (
    <Card aria-labelledby="atendentes">
      <CardHeader
        id="atendentes"
        title="Atendentes"
        description="Cada atendente tem um PIN de 4 números. É por ele que o balcão sabe quem registrou o desconto."
        action={<StaffDialog staff={null} locations={locations} action={actions.save} />}
      />
      {staff.length === 0 ? (
        <EmptyState zeca icon={<UserRound />} title="Nenhum atendente ainda" reason="Cadastre quem vai registrar descontos no balcão." />
      ) : (
        <ul className="mt-3 flex flex-col divide-y divide-border">
          {staff.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-semibold">
                  {s.displayName} {s.status === "suspended" ? <Badge tone="warning">Suspenso</Badge> : null}
                </p>
                <p className="text-body-md text-muted-foreground">{s.locationLabel ?? "Todos os endereços"}</p>
              </div>
              <StaffRowActions staff={s} locations={locations} actions={actions} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
