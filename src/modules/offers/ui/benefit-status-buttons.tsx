"use client";

import { useActionState, useState, useTransition } from "react";
import { Archive, Pause, Play } from "lucide-react";
import { ActionMenu } from "@/shared/ui/action-menu";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import type { FormState } from "@/shared/ui/form-status";
import { toast } from "@/shared/ui/toast-store";
import type { BenefitStatus } from "../domain/types";

type Action = (state: FormState, data: FormData) => Promise<FormState>;
type Target = "active" | "paused" | "archived";

const DONE: Record<Target, string> = { active: "Oferta ativada.", paused: "Oferta pausada.", archived: "Oferta arquivada." };

/** Pause, resume or archive an offer. Archiving asks first: it cannot be undone. */
export function BenefitStatusButtons({ benefitId, status, title, action }: { benefitId: string; status: BenefitStatus; title: string; action: Action }) {
  const [confirming, setConfirming] = useState(false);
  const [, startTransition] = useTransition();
  const [state, run, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const result = await action(previous, data);
    if (result?.success) {
      setConfirming(false);
      toast.success(DONE[data.get("status") as Target]);
    }
    return result;
  }, null);

  const send = (target: Target) => {
    const data = new FormData();
    data.set("benefitId", benefitId);
    data.set("status", target);
    startTransition(() => run(data));
  };

  return (
    <>
      <ActionMenu
        pending={pending}
        label={`Mais ações de ${title}`}
        items={[
          status === "active"
            ? { id: "pause", label: "Pausar", icon: <Pause />, onAction: () => send("paused") }
            : { id: "resume", label: "Retomar", icon: <Play />, onAction: () => send("active") },
          { id: "archive", label: "Arquivar", icon: <Archive />, destructive: true, onAction: () => setConfirming(true) },
        ]}
      />
      {state && !state.success ? <span role="alert" className="w-full text-label-sm text-denied">{state.error.message}</span> : null}
      <ConfirmDialog
        isOpen={confirming}
        onOpenChange={setConfirming}
        title={`Arquivar “${title}”?`}
        description="A oferta sai do catálogo e não volta. O histórico de usos continua guardado. Para oferecer de novo, crie uma nova oferta."
        confirmLabel="Arquivar oferta"
        pending={pending}
        onConfirm={() => send("archived")}
      />
    </>
  );
}
