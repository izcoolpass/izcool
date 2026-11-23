import { CircleCheck, CircleX, Clock, Undo2 } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, type BadgeTone } from "@/shared/ui/badge";
import { REQUEST_STATUS_LABEL, type RequestStatus } from "../domain/guardian-request";

const LOOK: Record<RequestStatus, { tone: BadgeTone; icon: ReactNode }> = {
  pending: { tone: "warning", icon: <Clock aria-hidden /> },
  approved: { tone: "success", icon: <CircleCheck aria-hidden /> },
  rejected: { tone: "danger", icon: <CircleX aria-hidden /> },
  cancelled: { tone: "neutral", icon: <Undo2 aria-hidden /> },
};

/** Color + icon + text, always (Em análise / Aprovado / Recusado / Cancelado). */
export function GuardianRequestStatus({ status }: { status: RequestStatus }) {
  return (
    <Badge tone={LOOK[status].tone} icon={LOOK[status].icon}>
      {REQUEST_STATUS_LABEL[status]}
    </Badge>
  );
}
