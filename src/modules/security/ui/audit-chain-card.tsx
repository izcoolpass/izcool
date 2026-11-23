import type { ReactNode } from "react";
import { Alert } from "@/shared/ui/alert";
import { formatDateTimeShort } from "@/shared/ui/format";
import type { AuditChainStatus } from "../application/audit-chain";

const MEANING = "Cada registro de auditoria guarda a marca do anterior. Se alguém alterasse ou apagasse um registro, a corrente quebraria neste ponto.";

/** The audit chain check as an alert: approved when intact, denied with the first broken record otherwise; null = could not check. */
export function AuditChainCard({ status, action }: { status: AuditChainStatus | null; action?: ReactNode }) {
  if (!status) {
    return (
      <Alert tone="warning" title="Cadeia não verificada" action={action}>
        Não foi possível conferir a corrente de auditoria agora. Tente de novo em instantes.
      </Alert>
    );
  }
  const checked = `Conferida em ${formatDateTimeShort(status.checkedAt)}.`;
  return (
    <Alert tone={status.intact ? "success" : "danger"} title={status.intact ? "Cadeia íntegra" : `Cadeia quebrada no registro ${status.brokenAtSeq}`} action={action}>
      <p>{MEANING}</p>
      <p className="tabular text-label-sm">{checked}</p>
    </Alert>
  );
}
