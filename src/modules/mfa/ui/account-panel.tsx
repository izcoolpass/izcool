import type { FormState } from "@/shared/ui/form-status";
import { Badge } from "@/shared/ui/badge";
import { ButtonLink } from "@/shared/ui/button-link";
import type { MfaStatus } from "../application/status";
import { RegenerateCodes } from "./regenerate-codes";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

const DATE = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Sao_Paulo" });

/**
 * "Verificação em duas etapas" on the super admin's account page. There is no switch to turn it off:
 * removing it is a maintenance script, on purpose (D120).
 */
export function MfaAccountPanel({ status, regenerate }: { status: MfaStatus; regenerate: Action }) {
  if (!status.enabled || !status.enabledSince) {
    return (
      <div className="flex flex-col gap-3">
        <Badge tone="warning">Não ativa</Badge>
        <ButtonLink href="/admin/verificacao/ativar" className="self-start">
          Ativar agora
        </ButtonLink>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="success">Ativa desde {DATE.format(status.enabledSince)}</Badge>
        <span className="text-body-md text-muted-foreground">
          {status.unusedCodes === 1 ? "1 código de recuperação sobrando" : `${status.unusedCodes} códigos de recuperação sobrando`}
        </span>
      </div>
      <RegenerateCodes action={regenerate} doneHref="/admin/conta" />
    </div>
  );
}
