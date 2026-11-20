"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@/shared/ui/button";
import type { Result } from "@/shared/kernel/result";

type RevealState = Result<{ cpf: string }> | null;
type Action = (state: RevealState, data: FormData) => Promise<RevealState>;

const VISIBLE_MS = 30_000;

/**
 * Masked CPF with an audited "show" (every click is a new reveal in the audit trail). The full
 * number lives only in this component's state and hides itself after 30 seconds.
 */
/** `idField` names what is sent: the card (`memberId`) or a pending CPF correction (`requestId`). */
export function CpfReveal({ id, idField = "memberId", masked, action }: { id: string; idField?: "memberId" | "requestId"; masked: string; action: Action }) {
  const [state, submit, pending] = useActionState(action, null);
  // The reveal result that was hidden again (by the button or the timer); a new reveal is a new object.
  const [hidden, setHidden] = useState<RevealState>(null);
  const visible = state?.success && hidden !== state ? state.data.cpf : null;

  useEffect(() => {
    if (!state?.success) return;
    const timer = setTimeout(() => setHidden(state), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [state]);

  return (
    <span className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2">
        <span className="tabular" aria-live="polite">{visible ?? masked}</span>
        {visible ? (
          <Button variant="ghost" size="sm" onPress={() => setHidden(state)}>
            <EyeOff aria-hidden />
            Ocultar
          </Button>
        ) : (
          <form action={submit}>
            <input type="hidden" name={idField} value={id} />
            <Button type="submit" variant="ghost" size="sm" loading={pending}>
              <Eye aria-hidden />
              Mostrar completo
            </Button>
          </form>
        )}
      </span>
      {state && !state.success ? <span className="text-label-sm font-normal text-denied">{state.error.message}</span> : null}
      {visible ? <span className="text-label-sm font-normal text-muted-foreground">Esta consulta fica registrada na auditoria.</span> : null}
    </span>
  );
}
