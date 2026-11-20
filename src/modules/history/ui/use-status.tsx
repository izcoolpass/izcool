import { Badge } from "@/shared/ui/badge";
import { USE_STATUS_LABEL, type UseStatus } from "../domain/types";

/** Colour, icon and text: a use that stood, or one that was cancelled; a courtesy gets its own tag. */
export function UseStatusBadge({ status, courtesy = false }: { status: UseStatus; courtesy?: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Badge tone={status === "approved" ? "success" : "danger"}>{USE_STATUS_LABEL[status]}</Badge>
      {courtesy ? <Badge tone="info">Cortesia</Badge> : null}
    </span>
  );
}
