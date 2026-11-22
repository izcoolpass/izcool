"use client";

import { useState } from "react";
import type { FormState } from "@/shared/ui/form-status";
import { CodeForm } from "./code-form";
import { codesOf } from "./codes-of";
import { RecoveryCodesPanel } from "./recovery-codes-panel";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

/** "Gerar novos códigos de recuperação": proof with the current app code, then the new codes, once. */
export function RegenerateCodes({ action, doneHref }: { action: Action; doneHref: string }) {
  const [codes, setCodes] = useState<readonly string[] | null>(null);
  if (codes) return <RecoveryCodesPanel codes={codes} doneHref={doneHref} doneLabel="Concluir" />;
  return (
    <CodeForm
      action={action}
      label="Código do app autenticador"
      description="Os códigos antigos deixam de valer."
      submitLabel="Gerar novos códigos"
      onSuccess={(data) => setCodes(codesOf(data))}
    />
  );
}
