"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/shared/ui/button";
import { ConfirmDialog } from "@/shared/ui/confirm-dialog";
import type { FormState } from "@/shared/ui/form-status";
import { toast } from "@/shared/ui/toast-store";

type Action = (state: FormState, data: FormData) => Promise<FormState>;

export function RemoveLocationButton({ locationId, label, action }: { locationId: string; label: string; action: Action }) {
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const [state, run, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const result = await action(previous, data);
    if (result?.success) toast.success("Endereço removido.");
    setOpen(false);
    return result;
  }, null);
  return (
    <>
      <Button variant="danger-ghost" size="sm" aria-label={`Remover ${label}`} onPress={() => setOpen(true)}>
        Remover
      </Button>
      {state && !state.success ? (
        <span role="alert" className="max-w-56 text-label-sm text-denied">
          {state.error.message}
        </span>
      ) : null}
      <ConfirmDialog
        isOpen={open}
        onOpenChange={setOpen}
        title={`Remover ${label}?`}
        description="Os atendentes ligados a este endereço passam a atender em todos."
        confirmLabel="Remover endereço"
        pending={pending}
        onConfirm={() => {
          const data = new FormData();
          data.set("locationId", locationId);
          startTransition(() => run(data));
        }}
      />
    </>
  );
}
